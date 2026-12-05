import fc from 'fast-check'
import { describe, expect, it, vi } from 'vitest'

let mockedMigrations: Array<{
  sql: string[]
  folderMillis: number
  hash: string
  bps: boolean
}> = []

vi.mock('drizzle-orm/migrator', () => ({
  readMigrationFiles: () => mockedMigrations,
}))

const { runSchemaMigrationFiles } =
  await import('~/processors/database/schema-migrator')

interface LedgerRow {
  hash: string
  created_at: string
}

function createFakePool(initialRows: LedgerRow[]) {
  const ledger: LedgerRow[] = initialRows.map((r) => ({ ...r }))
  const executedSql: string[] = []
  let inTx = false

  const client = {
    query: vi.fn(async (sql: string, params?: unknown[]) => {
      const trimmed = sql.trim()
      if (trimmed === 'BEGIN') {
        if (inTx) throw new Error('Nested BEGIN')
        inTx = true
        return { rows: [] }
      }
      if (trimmed === 'COMMIT') {
        if (!inTx) throw new Error('COMMIT without BEGIN')
        inTx = false
        return { rows: [] }
      }
      if (trimmed === 'ROLLBACK') {
        inTx = false
        return { rows: [] }
      }
      if (
        trimmed.startsWith('CREATE SCHEMA') ||
        trimmed.startsWith('CREATE TABLE')
      ) {
        return { rows: [] }
      }
      if (trimmed.startsWith('SELECT hash, created_at FROM')) {
        return { rows: ledger.map((r) => ({ ...r })) }
      }
      if (trimmed.startsWith('INSERT INTO')) {
        const [hash, createdAt] = params as [string, number]
        ledger.push({ hash, created_at: String(createdAt) })
        return { rows: [] }
      }
      if (trimmed.startsWith('UPDATE')) {
        const [createdAt, hash] = params as [number, string]
        for (const row of ledger) {
          if (row.hash === hash) row.created_at = String(createdAt)
        }
        return { rows: [] }
      }

      if (/\bconcurrently\b/i.test(trimmed) && inTx) {
        throw new Error(
          'CREATE INDEX CONCURRENTLY cannot run inside a transaction block',
        )
      }
      executedSql.push(trimmed)
      return { rows: [] }
    }),
    release: vi.fn(),
  }

  const pool = { connect: vi.fn(async () => client) } as any
  return { pool, ledger, executedSql }
}

describe('Schema migration waterline & ledger invariants (Suite 9)', () => {
  it('applies every unapplied migration once, stays idempotent, respects superseded rows, and runs CONCURRENTLY outside transactions', async () => {
    const arbMigration = fc.record({
      tag: fc.stringMatching(/^m_[a-z0-9]{4,8}$/),
      isConcurrent: fc.boolean(),
      preAppliedState: fc.constantFrom(
        'none',
        'applied_exact',
        'applied_rebased',
        'superseded_same_when',
      ),
    })

    await fc.assert(
      fc.asyncProperty(
        fc.array(arbMigration, { minLength: 1, maxLength: 8 }),
        async (specs) => {
          const baseWhen = 1_700_000_000_000
          const uniqueSpecs = specs.map((s, idx) => ({
            ...s,
            hash: `hash_${idx}_${s.tag}`,
            when: baseWhen + (idx + 1) * 10_000,
            sql: s.isConcurrent
              ? [
                  `ALTER TABLE t ADD COLUMN c_${idx} text`,
                  `CREATE INDEX CONCURRENTLY idx_${idx} ON t(c_${idx})`,
                ]
              : [`ALTER TABLE t ADD COLUMN c_${idx} text`],
          }))

          mockedMigrations = uniqueSpecs.map((s) => ({
            sql: s.sql,
            folderMillis: s.when,
            hash: s.hash,
            bps: true,
          }))

          const initialLedger: LedgerRow[] = []
          const expectedToRun: string[] = []

          for (const s of uniqueSpecs) {
            if (s.preAppliedState === 'applied_exact') {
              initialLedger.push({ hash: s.hash, created_at: String(s.when) })
            } else if (s.preAppliedState === 'applied_rebased') {
              // Same content hash, shifted timestamp from rebase
              initialLedger.push({
                hash: s.hash,
                created_at: String(s.when - 5_000),
              })
            } else if (s.preAppliedState === 'superseded_same_when') {
              // Superseded branch version sharing exact timestamp (9d34f8c7f):
              // MUST NOT raise waterline to skip this migration!
              initialLedger.push({
                hash: `old_branch_${s.hash}`,
                created_at: String(s.when),
              })
              expectedToRun.push(...s.sql)
            } else {
              expectedToRun.push(...s.sql)
            }
          }

          const { pool, ledger, executedSql } = createFakePool(initialLedger)

          await runSchemaMigrationFiles(pool, '/virtual/migrations')

          // 1. Exact SQL execution count (every unapplied runs once; applied never re-runs)
          expect(executedSql).toEqual(expectedToRun)

          // 2. Every bundled hash is now recorded in the ledger with aligned timestamp
          const ledgerByHash = new Map(
            ledger.map((r) => [r.hash, r.created_at]),
          )
          for (const s of uniqueSpecs) {
            expect(ledgerByHash.get(s.hash)).toBe(String(s.when))
          }

          // 3. Idempotence: a second run executes zero SQL statements
          const executedBeforeSecondRun = executedSql.length
          await runSchemaMigrationFiles(pool, '/virtual/migrations')
          expect(executedSql.length).toBe(executedBeforeSecondRun)
        },
      ),
      { numRuns: 100 },
    )
  })
})
