import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

import { createPgTestDatabase } from 'test/helper/pg-verify-url'
import { describe, expect, it } from 'vitest'

import { runSchemaMigrationFiles } from '~/processors/database/schema-migrator'

const migrationsDir = path.resolve(
  __dirname,
  '../../../src/database/migrations',
)
const TAG = '0051_note_announced_at'

interface JournalEntry {
  idx: number
  tag: string
}

/** Copies every migration before the announced_at one into a temp folder. */
const folderBeforeAnnouncedAt = () => {
  const journal = JSON.parse(
    fs.readFileSync(path.join(migrationsDir, 'meta', '_journal.json'), 'utf8'),
  ) as { entries: JournalEntry[] }
  const target = journal.entries.find((entry) => entry.tag === TAG)
  if (!target) throw new Error(`${TAG} is missing from the journal`)
  const prior = journal.entries.filter((entry) => entry.idx < target.idx)
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mx-note-announced-'))
  fs.mkdirSync(path.join(dir, 'meta'), { recursive: true })
  for (const entry of prior) {
    fs.copyFileSync(
      path.join(migrationsDir, `${entry.tag}.sql`),
      path.join(dir, `${entry.tag}.sql`),
    )
  }
  fs.writeFileSync(
    path.join(dir, 'meta', '_journal.json'),
    JSON.stringify({ ...journal, entries: prior }, null, 2),
  )
  return dir
}

describe('note announced_at migration', () => {
  it('marks visible notes as announced and leaves scheduled ones pending', async () => {
    const context = await createPgTestDatabase('mx_note_announced_at', {
      migrate: false,
    })
    try {
      await runSchemaMigrationFiles(context.pool, folderBeforeAnnouncedAt())
      const created = '2026-01-01T00:00:00.000Z'
      const pastPublic = '2026-02-01T00:00:00.000Z'
      await context.pool.query(
        `INSERT INTO notes (id, content_format, created_at, public_at, is_published) VALUES
          ('1', 'markdown', $1, NULL, true),
          ('2', 'markdown', $1, $2, true),
          ('3', 'markdown', $1, now() + interval '1 day', true),
          ('4', 'markdown', $1, NULL, false)`,
        [created, pastPublic],
      )

      await runSchemaMigrationFiles(context.pool, migrationsDir)

      const { rows } = await context.pool.query(
        'SELECT id::text AS id, announced_at FROM notes ORDER BY id',
      )
      const announced = Object.fromEntries(
        rows.map((row: { id: string; announced_at: Date | null }) => [
          row.id,
          row.announced_at?.toISOString() ?? null,
        ]),
      )
      expect(announced).toEqual({
        '1': created,
        '2': pastPublic,
        '3': null,
        '4': created,
      })
    } finally {
      await context.close()
    }
  }, 180_000)
})
