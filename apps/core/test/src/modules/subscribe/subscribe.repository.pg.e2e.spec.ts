import { drizzle } from 'drizzle-orm/node-postgres'
import { Pool } from 'pg'
import { createIsolatedPgDatabase } from 'test/helper/pg-testcontainer'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'

import { SubscribeRepository } from '~/modules/subscribe/subscribe.repository'
import type { AppDatabase } from '~/processors/database/postgres.provider'
import { SnowflakeService } from '~/shared/id/snowflake.service'

describe('subscribe search scope (real PG)', () => {
  let pool: Pool
  let database: Awaited<ReturnType<typeof createIsolatedPgDatabase>>
  let repo: SubscribeRepository

  beforeAll(async () => {
    database = await createIsolatedPgDatabase()
    pool = new Pool({ connectionString: database.getConnectionUri() })
    repo = new SubscribeRepository(
      drizzle(pool) as unknown as AppDatabase,
      new SnowflakeService(),
    )
  }, 120_000)

  afterAll(async () => {
    await pool?.end()
    await database?.drop()
  })

  beforeEach(async () => {
    await repo.deleteAll()
    for (const email of [
      'alice@gmail.com',
      'bob@GMAIL.com',
      'carol@example.com',
    ]) {
      await repo.create({ email, cancelToken: email, subscribe: 1 })
    }
  })

  it('lists only subscribers whose email matches the search, case-insensitively', async () => {
    const result = await repo.list(1, 10, 'gmail')
    expect(result.data.map((row) => row.email).sort()).toEqual([
      'alice@gmail.com',
      'bob@GMAIL.com',
    ])
    expect(result.pagination.total).toBe(2)
  })

  it('lists everyone without a search', async () => {
    const result = await repo.list(1, 10)
    expect(result.pagination.total).toBe(3)
  })

  it('deletes only the subscribers matching the search', async () => {
    const deleted = await repo.deleteMatching('gmail')
    expect(deleted).toBe(2)
    const rest = await repo.list(1, 10)
    expect(rest.data.map((row) => row.email)).toEqual(['carol@example.com'])
  })
})
