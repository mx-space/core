import path from 'node:path'

import {
  Inject,
  Injectable,
  Logger,
  type OnApplicationShutdown,
} from '@nestjs/common'
import { sql } from 'drizzle-orm'
import { readMigrationFiles } from 'drizzle-orm/migrator'
import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres'
import pkg from 'pg'

import { POSTGRES } from '~/app.config'
import { PG_DB_TOKEN, PG_POOL_TOKEN } from '~/constants/system.constant'
import * as schema from '~/database/schema'

const { Pool } = pkg
type PgPool = pkg.Pool

export type DrizzleSchema = typeof schema
export type AppDatabase = NodePgDatabase<DrizzleSchema>

const logger = new Logger('PostgresProvider')

const POOL_END_TIMEOUT_MS = 5_000

let cachedPool: PgPool | null = null
let cachedDb: AppDatabase | null = null
let verifiedSchema: { db: AppDatabase; folder: string } | null = null
const poolOwners = new WeakMap<PgPool, number>()
const closingPools = new WeakMap<PgPool, Promise<void>>()

export const db = new Proxy({} as AppDatabase, {
  get(_target, prop) {
    if (!cachedDb) {
      throw new Error('PostgreSQL db requested before initialization')
    }
    const value = Reflect.get(cachedDb, prop, cachedDb)
    return typeof value === 'function' ? value.bind(cachedDb) : value
  },
})

export async function createPool(): Promise<PgPool> {
  if (cachedPool) return cachedPool
  const pool = new Pool({
    connectionString: POSTGRES.connectionString,
    host: POSTGRES.host,
    port: POSTGRES.port,
    user: POSTGRES.user,
    password: POSTGRES.password,
    database: POSTGRES.database,
    max: POSTGRES.maxPoolSize,
    ssl: POSTGRES.ssl,
  })
  pool.on('error', (err) => {
    logger.error(`PostgreSQL pool error: ${err.message}`, err.stack)
  })
  cachedPool = pool
  return pool
}

export function createDb(pool: PgPool): AppDatabase {
  if (cachedDb) return cachedDb
  cachedDb = drizzle(pool, { schema, casing: 'snake_case' })
  return cachedDb
}

export function resolveMigrationsFolder(): string {
  return process.env.MIGRATIONS_DIR
    ? path.resolve(process.env.MIGRATIONS_DIR)
    : path.resolve(process.cwd(), 'src', 'database', 'migrations')
}

export class SchemaBehindError extends Error {
  constructor(
    public readonly expectedTimestamp: number,
    public readonly actualTimestamp: string | null,
    public readonly expectedHash: string | undefined,
  ) {
    super(
      `Schema is behind. Expected migration timestamp ${expectedTimestamp} ` +
        `(hash=${expectedHash ?? 'n/a'}), database has ` +
        `${actualTimestamp ?? '<none>'}. Run "node migrate.mjs" (or "pnpm -C apps/core migrate") ` +
        `as a release step before starting the app.`,
    )
    this.name = 'SchemaBehindError'
  }
}

export class MigrationDriftError extends Error {
  constructor(
    public readonly timestamp: number,
    public readonly expectedHash: string,
    public readonly actualHash: string,
  ) {
    super(
      `Migration drift detected at timestamp ${timestamp}: bundled hash ` +
        `${expectedHash}, database has ${actualHash}. A migration that was ` +
        `already applied has been edited; this is not safe to recover ` +
        `automatically.`,
    )
    this.name = 'MigrationDriftError'
  }
}

/**
 * Verify that every bundled migration has been applied.
 *
 * Throws `SchemaBehindError` if the database is missing migrations and
 * `MigrationDriftError` if a previously-applied migration's hash differs
 * from what the bundle expects.
 *
 * The check compares the full set of recorded hashes rather than the newest
 * `created_at`: journal timestamps are not guaranteed monotonic across merged
 * branches, so a single watermark lets a migration slip through unapplied.
 *
 * Schema mutation is the responsibility of the dedicated `migrate.mjs`
 * binary (see `apps/core/src/bin/migrate.ts`); the app refuses to start
 * if the schema is not current.
 */
function isUndefinedTableError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false
  const err = error as { code?: unknown; cause?: unknown }
  if (err.code === '42P01') return true
  if (err.cause && typeof err.cause === 'object') {
    return (err.cause as { code?: unknown }).code === '42P01'
  }
  return false
}

export async function assertSchemaCurrent(
  db: AppDatabase,
  migrationsFolder: string,
): Promise<void> {
  const files = readMigrationFiles({ migrationsFolder })
  const last = files.at(-1)
  if (!last) return

  let result: { rows: { created_at: string; hash: string }[] }
  try {
    result = await db.execute<{ created_at: string; hash: string }>(sql`
      SELECT created_at, hash FROM drizzle.__drizzle_migrations
    `)
  } catch (error) {
    if (isUndefinedTableError(error)) {
      throw new SchemaBehindError(last.folderMillis, null, last.hash)
    }
    throw error
  }

  const appliedHashes = new Set(result.rows.map((row) => row.hash))
  const hashByTimestamp = new Map(
    result.rows.map((row) => [Number(row.created_at), row.hash]),
  )
  const newestTimestamp = result.rows.length
    ? String(Math.max(...result.rows.map((row) => Number(row.created_at))))
    : null

  for (const file of files) {
    if (appliedHashes.has(file.hash)) continue

    const recordedHash = hashByTimestamp.get(file.folderMillis)
    if (recordedHash !== undefined) {
      throw new MigrationDriftError(file.folderMillis, file.hash, recordedHash)
    }
    throw new SchemaBehindError(file.folderMillis, newestTimestamp, file.hash)
  }
}

export async function ensureSchemaVerified(
  db: AppDatabase,
  migrationsFolder: string,
): Promise<void> {
  if (
    verifiedSchema &&
    verifiedSchema.db === db &&
    verifiedSchema.folder === migrationsFolder
  ) {
    return
  }
  await assertSchemaCurrent(db, migrationsFolder)
  verifiedSchema = { db, folder: migrationsFolder }
}

export async function disposePool(): Promise<void> {
  const pool = cachedPool
  cachedPool = null
  cachedDb = null
  verifiedSchema = null
  if (pool) await closePool(pool)
}

// The cached pool is intentionally left in place after it ends: work that
// outlives app.close() then fails on the ended pool instead of silently
// opening a new one nothing will ever close. Only disposePool() resets it.
function closePool(pool: PgPool): Promise<void> {
  const closing = closingPools.get(pool)
  if (closing) return closing

  const result = endPool(pool)
  closingPools.set(pool, result)
  return result
}

async function endPool(pool: PgPool): Promise<void> {
  let timer: NodeJS.Timeout | undefined
  const timeout = new Promise<'timeout'>((resolve) => {
    timer = setTimeout(resolve, POOL_END_TIMEOUT_MS, 'timeout')
    timer.unref()
  })
  try {
    const outcome = await Promise.race([pool.end(), timeout])
    if (outcome === 'timeout') {
      logger.warn(
        `PostgreSQL pool did not drain within ${POOL_END_TIMEOUT_MS}ms; ` +
          `${pool.totalCount - pool.idleCount} client(s) still checked out`,
      )
    }
  } finally {
    clearTimeout(timer)
  }
}

@Injectable()
export class PostgresPoolLifecycle implements OnApplicationShutdown {
  private released = false

  constructor(@Inject(PG_POOL_TOKEN) private readonly pool: PgPool) {
    poolOwners.set(pool, (poolOwners.get(pool) ?? 0) + 1)
  }

  async onApplicationShutdown(): Promise<void> {
    if (this.released) return
    this.released = true

    const remaining = (poolOwners.get(this.pool) ?? 1) - 1
    if (remaining > 0) {
      poolOwners.set(this.pool, remaining)
      return
    }

    poolOwners.delete(this.pool)
    await closePool(this.pool)
  }
}

export const postgresProviders = [
  {
    provide: PG_POOL_TOKEN,
    useFactory: async () => {
      const pool = await createPool()
      const db = createDb(pool)
      await ensureSchemaVerified(db, resolveMigrationsFolder())
      logger.log('Schema verified, postgres pool ready')
      return pool
    },
  },
  {
    provide: PG_DB_TOKEN,
    useFactory: () => {
      if (!cachedPool || !cachedDb) {
        throw new Error(
          'PG_DB_TOKEN requested before PG_POOL_TOKEN was initialized',
        )
      }
      return cachedDb
    },
    inject: [PG_POOL_TOKEN],
  },
]

/**
 * Test-only override. Replaces the cached pool/db instances so test fixtures
 * can point at a per-suite container. Production code should never call this.
 */
export function __setTestPostgresInstance(
  pool: PgPool | null,
  db: AppDatabase | null,
): void {
  cachedPool = pool
  cachedDb = db
  verifiedSchema = null
}
