import { createHash } from 'node:crypto'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'

import fc from 'fast-check'
import { describe, expect, it, vi } from 'vitest'

import { runSchemaMigrationFiles } from '~/processors/database/schema-migrator'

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
        fc.array(arbMigration, { minLength: 1, maxLength: 6 }),
        async (specs) => {
          const baseWhen = 1_700_000_000_000
          const dir = mkdtempSync(path.join(tmpdir(), 'mx-mig-pbt-'))
          try {
            mkdirSync(path.join(dir, 'meta'), { recursive: true })

            const uniqueSpecs = specs.map((s, idx) => {
              const tag = `${String(idx).padStart(4, '0')}_${s.tag}`
              const sqlStatements = s.isConcurrent
                ? [
                    `ALTER TABLE t ADD COLUMN c_${idx} text;`,
                    `CREATE INDEX CONCURRENTLY idx_${idx} ON t(c_${idx});`,
                  ]
                : [`ALTER TABLE t ADD COLUMN c_${idx} text;`]
              const fileContent = sqlStatements.join(
                '--> statement-breakpoint\n',
              )
              writeFileSync(path.join(dir, `${tag}.sql`), fileContent, 'utf8')
              const hash = createHash('sha256')
                .update(fileContent)
                .digest('hex')
              return {
                ...s,
                idx,
                tag,
                hash,
                when: baseWhen + (idx + 1) * 10_000,
                sql: sqlStatements,
              }
            })

            writeFileSync(
              path.join(dir, 'meta', '_journal.json'),
              JSON.stringify({
                version: '7',
                dialect: 'postgresql',
                entries: uniqueSpecs.map((s) => ({
                  idx: s.idx,
                  version: '7',
                  when: s.when,
                  tag: s.tag,
                  breakpoints: true,
                })),
              }),
              'utf8',
            )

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

            await runSchemaMigrationFiles(pool, dir)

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
            await runSchemaMigrationFiles(pool, dir)
            expect(executedSql.length).toBe(executedBeforeSecondRun)
          } finally {
            rmSync(dir, { recursive: true, force: true })
          }
        },
      ),
      { numRuns: 50 },
    )
  })
})
