import type { Pool } from 'pg'
import {
  createPgTestDatabase,
  type PgTestDatabase,
} from 'test/helper/pg-verify-url'

import { notes } from '~/database/schema'
import { NoteRepository } from '~/modules/note/note.repository'
import { SnowflakeService } from '~/shared/id/snowflake.service'
import { ContentFormat } from '~/shared/types/content-format.type'

describe('NoteRepository', () => {
  let context: PgTestDatabase
  let pool: Pool
  let db: PgTestDatabase['db']
  let repository: NoteRepository
  let snowflake: SnowflakeService

  beforeAll(async () => {
    context = await createPgTestDatabase('mx_note')
    pool = context.pool
    db = context.db
    snowflake = new SnowflakeService()
    repository = new NoteRepository(db as any, snowflake)
  }, 60_000)

  beforeEach(async () => {
    await pool.query('truncate table notes restart identity cascade')
  })

  afterAll(async () => {
    if (context) await context.close()
  })

  it('uses the notes.nid identity sequence for consecutive creates', async () => {
    const first = await repository.create({
      title: 'First',
      contentFormat: ContentFormat.Markdown,
    })
    const second = await repository.create({
      title: 'Second',
      contentFormat: ContentFormat.Markdown,
    })

    expect(first.nid).toBe(1)
    expect(second.nid).toBe(2)
  })

  it('returns only the newest visible note identity, excluding drafts, passwords and future publications', async () => {
    expect(await repository.getLatestVisibleId()).toBeNull()
    const visible = await repository.create({
      title: 'Visible',
      text: 'large body '.repeat(10000),
      contentFormat: ContentFormat.Markdown,
      createdAt: new Date('2020-01-01'),
    })
    for (const hidden of [
      { isPublished: false },
      { password: 'secret' },
      { publicAt: new Date('2999-01-01') },
    ]) {
      await repository.create({
        contentFormat: ContentFormat.Markdown,
        createdAt: new Date('2026-01-01'),
        ...hidden,
      })
    }
    expect(await repository.getLatestVisibleId()).toEqual({
      id: visible.id,
      nid: visible.nid,
    })
  })

  it('continues after the existing max nid once the identity sequence is aligned', async () => {
    await db.insert(notes).values({
      id: snowflake.nextId(),
      nid: 41,
      title: 'Imported',
      contentFormat: ContentFormat.Markdown,
    })

    await pool.query(`
      select setval(
        pg_get_serial_sequence('notes', 'nid'),
        (select coalesce(max(nid), 0) + 1 from notes),
        false
      )
    `)

    const created = await repository.create({
      title: 'After import',
      contentFormat: ContentFormat.Markdown,
    })

    expect(created.nid).toBe(42)
  })

  describe('scheduled announcements', () => {
    const past = () => new Date(Date.now() - 60_000)
    const future = () => new Date(Date.now() + 3_600_000)
    const markdown = { contentFormat: ContentFormat.Markdown }

    it('claims each due scheduled note once', async () => {
      const due = await repository.create({ ...markdown, publicAt: past() })
      await repository.create({ ...markdown, publicAt: future() })
      await repository.create(markdown)
      await repository.create({
        ...markdown,
        isPublished: false,
        publicAt: past(),
      })

      expect(await repository.claimDueAnnouncements(10)).toEqual([due.id])
      expect(await repository.claimDueAnnouncements(10)).toEqual([])
    })

    it('skips a scheduled note that was already announced', async () => {
      const note = await repository.create({ ...markdown, publicAt: past() })
      await repository.markAnnounced(note.id)

      expect(await repository.claimDueAnnouncements(10)).toEqual([])
    })

    it('claims a note only once it is visible', async () => {
      const note = await repository.create({ ...markdown, publicAt: future() })
      expect(await repository.claimAnnouncement(note.id)).toBe(false)

      await repository.update(note.id, { publicAt: null })

      expect(await repository.claimAnnouncement(note.id)).toBe(true)
      expect(await repository.claimAnnouncement(note.id)).toBe(false)
    })
  })
})
