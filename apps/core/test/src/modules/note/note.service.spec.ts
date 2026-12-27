import { describe, expect, it, vi } from 'vitest'

import { createPgRepositoryMock, now } from '@/helper/pg-repository-mock'
import { ArticleTypeEnum } from '~/constants/article.constant'
import { BusinessEvents, EventScope } from '~/constants/business-event.constant'
import { DraftRefType } from '~/modules/draft/draft.enum'
import { FileReferenceType } from '~/modules/file/file-reference.enum'
import type { NoteRepository, NoteRow } from '~/modules/note/note.repository'
import { NoteService } from '~/modules/note/note.service'
import { ContentFormat } from '~/shared/types/content-format.type'
import { scheduleManager } from '~/utils/schedule.util'

const runScheduled = async () => {
  const [callback] = vi.mocked(scheduleManager.schedule).mock.calls.at(-1)!
  await callback()
}

const createNote = (overrides: Partial<NoteRow> = {}): NoteRow => ({
  id: 'note-1' as any,
  nid: 1,
  title: 'Note',
  slug: 'note',
  text: 'body',
  content: null,
  contentFormat: ContentFormat.Markdown,
  images: [],
  meta: null,
  isPublished: true,
  hasPassword: false,
  publicAt: null,
  mood: null,
  weather: null,
  bookmark: false,
  coordinates: null,
  location: null,
  readCount: 0,
  likeCount: 0,
  topicId: null,
  topic: null,
  createdAt: now,
  modifiedAt: null,
  ...overrides,
})

const createService = () => {
  const repository = createPgRepositoryMock<NoteRepository>()
  const imageService = { saveImageDimensionsFromMarkdownText: vi.fn() }
  const fileReferenceService = {
    activateReferences: vi.fn(),
    removeReferencesForDocument: vi.fn(),
    updateReferencesForDocument: vi.fn(),
  }
  const eventManager = { emit: vi.fn() }
  const lexicalService = { normalizeContentForStorage: vi.fn() }
  const contentMigrationCommitService = {
    commitMarkdownToLexical: vi.fn(),
  }
  const slugTrackerService = {
    createTracker: vi.fn(),
    findTrackerBySlug: vi.fn(),
    deleteAllTracker: vi.fn(),
  }
  const aiSlugBackfillService = {
    createBackfillTaskForNotes: vi.fn().mockResolvedValue(undefined),
  }
  const commentService = { deleteForRef: vi.fn() }
  const draftService = {
    deleteByRef: vi.fn(),
  }
  const enrichmentService = { scheduleDocPrefetch: vi.fn() }
  const service = new NoteService(
    repository as any,
    imageService as any,
    fileReferenceService as any,
    eventManager as any,
    lexicalService as any,
    contentMigrationCommitService as any,
    slugTrackerService as any,
    aiSlugBackfillService as any,
    enrichmentService as any,
    commentService as any,
    draftService as any,
  )

  return {
    commentService,
    draftService,
    eventManager,
    fileReferenceService,
    repository,
    service,
    slugTrackerService,
  }
}

describe('NoteService', () => {
  it('creates notes with database-generated nid and normalized slug', async () => {
    const { repository, service } = createService()
    repository.findBySlug.mockResolvedValue(null)
    repository.create.mockResolvedValue(createNote({ slug: 'hello' }))

    await service.create({
      nid: 42,
      title: 'Hello',
      slug: 'Hello!',
      text: 'body',
    } as any)

    const createInput = repository.create.mock.calls[0][0]
    expect(createInput).not.toHaveProperty('nid')
    expect(createInput).toEqual(
      expect.objectContaining({
        slug: 'hello',
        contentFormat: ContentFormat.Markdown,
      }),
    )
  })

  it('tracks SEO path changes when slug changes', async () => {
    const { repository, service, slugTrackerService } = createService()
    repository.findById.mockResolvedValue(createNote({ slug: 'old-note' }))
    repository.findBySlug.mockResolvedValue(null)
    repository.update.mockResolvedValue(createNote({ slug: 'new-note' }))

    await service.updateById('note-1', { slug: 'new note' } as any)

    expect(slugTrackerService.createTracker).toHaveBeenCalledWith(
      '/notes/2026/1/1/old-note',
      ArticleTypeEnum.Note,
      'note-1',
    )
    expect(repository.update).toHaveBeenCalledWith(
      'note-1',
      expect.objectContaining({ slug: 'new-note' }),
    )
  })

  it('emits NOTE_CREATE when a note goes online for the first time', async () => {
    vi.useFakeTimers()
    const { eventManager, service } = createService()

    ;(service as any).broadcastNoteUpdateEvent(
      createNote({ isPublished: true }),
      false,
      true,
    )
    await vi.advanceTimersByTimeAsync(1100)
    vi.useRealTimers()

    expect(eventManager.emit).toHaveBeenCalledWith(
      BusinessEvents.NOTE_CREATE,
      { id: 'note-1' },
      { scope: EventScope.TO_SYSTEM_VISITOR },
    )
  })

  it('announces a created note', async () => {
    const { eventManager, repository, service } = createService()
    repository.findBySlug.mockResolvedValue(null)
    repository.create.mockResolvedValue(createNote({ isPublished: true }))

    await service.create({ title: 'Hello', slug: 'hello', text: 'body' } as any)
    await runScheduled()

    expect(eventManager.emit).toHaveBeenCalledWith(
      BusinessEvents.NOTE_CREATE,
      expect.anything(),
      expect.anything(),
    )
  })

  it('creates a silent note without announcing it', async () => {
    const { eventManager, repository, service } = createService()
    repository.findBySlug.mockResolvedValue(null)
    repository.create.mockResolvedValue(createNote({ isPublished: false }))

    await service.create(
      { title: 'Hello', slug: 'hello', text: 'body' } as any,
      {
        silent: true,
      },
    )
    await runScheduled()

    expect(eventManager.emit).not.toHaveBeenCalledWith(
      BusinessEvents.NOTE_CREATE,
      expect.anything(),
      expect.anything(),
    )
  })

  it('holds back NOTE_CREATE for a first publish scheduled in the future', async () => {
    vi.useFakeTimers()
    const { eventManager, repository, service } = createService()

    ;(service as any).broadcastNoteUpdateEvent(
      createNote({ publicAt: new Date(Date.now() + 3_600_000) }),
      false,
      true,
    )
    await vi.advanceTimersByTimeAsync(1100)
    vi.useRealTimers()

    expect(eventManager.emit).not.toHaveBeenCalled()
    expect(repository.markAnnounced).not.toHaveBeenCalled()
  })

  it('records the announcement when a first publish goes out', async () => {
    vi.useFakeTimers()
    const { repository, service } = createService()

    ;(service as any).broadcastNoteUpdateEvent(createNote(), false, true)
    await vi.advanceTimersByTimeAsync(1100)
    vi.useRealTimers()

    expect(repository.markAnnounced).toHaveBeenCalledWith('note-1')
  })

  it('keeps updates to a scheduled note away from visitors', async () => {
    vi.useFakeTimers()
    const { eventManager, service } = createService()

    ;(service as any).broadcastNoteUpdateEvent(
      createNote({ publicAt: new Date(Date.now() + 3_600_000) }),
      true,
    )
    await vi.advanceTimersByTimeAsync(1100)
    vi.useRealTimers()

    expect(eventManager.emit).toHaveBeenCalledWith(
      BusinessEvents.NOTE_UPDATE,
      { id: 'note-1' },
      { scope: EventScope.TO_SYSTEM },
    )
  })

  it('does not announce a created note scheduled in the future', async () => {
    const { eventManager, repository, service } = createService()
    repository.findBySlug.mockResolvedValue(null)
    repository.create.mockResolvedValue(
      createNote({ publicAt: new Date(Date.now() + 3_600_000) }),
    )

    await service.create({ title: 'Hello', slug: 'hello', text: 'body' } as any)
    await runScheduled()

    expect(eventManager.emit).not.toHaveBeenCalledWith(
      BusinessEvents.NOTE_CREATE,
      expect.anything(),
      expect.anything(),
    )
  })

  it('announces a scheduled note at once when its public time is removed', async () => {
    const { eventManager, repository, service } = createService()
    repository.findById.mockResolvedValue(
      createNote({ publicAt: new Date(Date.now() + 3_600_000) }),
    )
    repository.update.mockResolvedValue(createNote({ publicAt: null }))
    repository.claimAnnouncement.mockResolvedValue(true)

    await service.updateById('note-1', { publicAt: null } as any)

    expect(repository.claimAnnouncement).toHaveBeenCalledWith('note-1')
    expect(eventManager.emit).toHaveBeenCalledWith(
      BusinessEvents.NOTE_CREATE,
      { id: 'note-1' },
      { scope: EventScope.TO_SYSTEM_VISITOR },
    )
  })

  it('emits NOTE_UNPUBLISH without permanent-delete semantics', async () => {
    vi.useFakeTimers()
    const { eventManager, service } = createService()

    ;(service as any).broadcastNoteUpdateEvent(
      createNote({ isPublished: false }),
      true,
    )
    await vi.advanceTimersByTimeAsync(1100)
    vi.useRealTimers()

    expect(eventManager.emit).toHaveBeenCalledWith(
      BusinessEvents.NOTE_UNPUBLISH,
      { id: 'note-1' },
      { scope: EventScope.TO_SYSTEM_VISITOR },
    )
  })

  it('deletes note-related comments, drafts, file references, and slug trackers', async () => {
    const {
      commentService,
      draftService,
      fileReferenceService,
      repository,
      service,
      slugTrackerService,
    } = createService()
    repository.findById.mockResolvedValue(createNote())
    repository.deleteById.mockResolvedValue(createNote())

    await service.deleteById('note-1')

    expect(repository.deleteById).toHaveBeenCalledWith('note-1')
    expect(commentService.deleteForRef).toHaveBeenCalled()
    expect(draftService.deleteByRef).toHaveBeenCalledWith(
      DraftRefType.Note,
      'note-1',
    )
    expect(
      fileReferenceService.removeReferencesForDocument,
    ).toHaveBeenCalledWith('note-1', FileReferenceType.Note)
    expect(slugTrackerService.deleteAllTracker).toHaveBeenCalledWith('note-1')
  })
})

describe('NoteService.getLatestNoteId', () => {
  it('returns null instead of throwing when no visible note exists', async () => {
    const { repository, service } = createService()
    repository.getLatestVisibleId.mockResolvedValue(null)

    await expect(service.getLatestNoteId()).resolves.toBeNull()
  })

  it('returns id and nid of the latest visible note', async () => {
    const { repository, service } = createService()
    repository.getLatestVisibleId.mockResolvedValue({
      id: 'note-9' as any,
      nid: 9,
    })

    await expect(service.getLatestNoteId()).resolves.toEqual({
      id: 'note-9',
      nid: 9,
    })
  })
})
