import { BadRequestException } from '@nestjs/common'
import { describe, expect, it, vi } from 'vitest'

import { AppErrorCode } from '~/common/errors/app-error-code'
import { AppException } from '~/common/errors/exception.types'
import { DraftRefType } from '~/modules/draft/draft.enum'
import { CreatePublishJobSchema } from '~/modules/publish/publish.schema'
import { PublishService } from '~/modules/publish/publish.service'
import type {
  PublishAiResourceRequest,
  PublishTaskPayload,
} from '~/modules/publish/publish.types'
import { type TaskHandler, TaskStatus } from '~/processors/task-queue'

const snapshot = {
  content: null,
  contentFormat: 'markdown',
  images: [],
  meta: { nested: { value: 1 } },
  text: 'Body',
  title: 'Selected title',
  typeSpecificData: { slug: 'selected-title' },
}

const makeBranch = () => ({
  baseRevision: { ...snapshot, id: 'published-1' },
  baseRevisionId: 'published-1',
  commonAncestorRevisionId: 'published-1',
  document: {
    id: 'document-1',
    publishAiResources: null as PublishAiResourceRequest[] | null,
    publishedRevisionId: 'published-1',
    refId: 'post-1',
    refType: DraftRefType.Post,
  },
  documentId: 'document-1',
  headRevision: { ...snapshot, id: 'revision-2' },
  headRevisionId: 'revision-2',
  id: 'branch-1',
  publishedRevision: { ...snapshot, id: 'published-1' },
  relationToPublished: 'ancestor',
  status: 'active',
})

const harness = (options: { crdt?: boolean; online?: boolean } = {}) => {
  const branch = makeBranch()
  const checkpoints = new Map<string, Record<string, unknown>>([
    [
      'checkpoint-1',
      {
        ...snapshot,
        documentId: 'document-1',
        id: 'checkpoint-1',
        kind: 'publish',
        title: 'Checkpoint title',
      },
    ],
  ])
  const order: string[] = []
  let handler: TaskHandler<PublishTaskPayload> | undefined
  let payload: PublishTaskPayload | undefined
  const drafts = {
    findById: vi.fn(async () => branch),
    findRevisionById: vi.fn(async (id: string) => checkpoints.get(id) ?? null),
    usesCrdt: vi.fn(async () => options.crdt ?? false),
    linkDocument: vi.fn(),
    recordPublication: vi.fn(async () => ({ kind: 'ok' })),
    setPublishAiResources: vi.fn(),
  }
  const posts = {
    create: vi.fn(),
    findById: vi.fn(async () => ({
      contentFormat: 'markdown',
      id: 'post-1',
      isPublished: options.online ?? true,
    })),
    updateById: vi.fn(async (_id: string, data: { isPublished?: boolean }) => {
      if (data.isPublished === true) order.push('publish')
      return { id: 'post-1', isPublished: true }
    }),
  }
  const aiTask = (name: string) =>
    vi.fn(async () => {
      order.push(name)
      return { taskId: `task-${name}` }
    })
  const aiTasks = {
    createInsightsTask: aiTask('insights'),
    createSummaryTask: aiTask('summary'),
    createTranslationTask: aiTask('translation'),
    createTtsTask: aiTask('tts'),
  }
  const tasks = {
    cancelTask: vi.fn(),
    createTask: vi.fn(async ({ payload: selected }) => {
      payload = selected
      return { id: 'publish-task-1' }
    }),
    getTask: vi.fn(async (id: string) => {
      order.push(`wait:${id}`)
      return { id, status: TaskStatus.Completed }
    }),
  }
  const notes = {
    create: vi.fn(),
    findById: vi.fn(async () => ({
      contentFormat: 'markdown',
      id: 'note-1',
      isPublished: options.online ?? true,
    })),
    updateById: vi.fn(async () => ({ id: 'note-1', isPublished: true })),
  }
  const processor = {
    registerHandler: vi.fn((registered) => {
      handler = registered
    }),
  }
  const service = new PublishService(
    drafts as never,
    posts as never,
    notes as never,
    { create: vi.fn(), findById: vi.fn(), updateById: vi.fn() } as never,
    { dryRunMarkdownToLexical: vi.fn() } as never,
    aiTasks as never,
    tasks as never,
    processor as never,
  )
  service.onModuleInit()

  const create = (
    confirmDiverged = false,
    aiResources?: unknown,
    revisionId: string = branch.headRevisionId,
    rememberAiResources?: boolean,
  ) =>
    service.create({
      aiResources,
      branchId: branch.id,
      confirmDiverged,
      expectedPublishedRevisionId: branch.document.publishedRevisionId,
      rememberAiResources,
      revisionId,
    } as never)
  const run = async (signal = new AbortController().signal) => {
    const setResult = vi.fn()
    await handler!.execute(payload!, {
      appendLog: vi.fn(),
      incrementCost: vi.fn(),
      incrementTokens: vi.fn(),
      isAborted: () => false,
      setResult,
      setStatus: vi.fn(),
      signal,
      streamPusher: vi.fn(),
      taskId: 'publish-task-1',
      updateProgress: vi.fn(),
    })
    return setResult
  }

  return {
    aiTasks,
    branch,
    create,
    drafts,
    notes,
    order,
    payload: () => payload!,
    posts,
    run,
    tasks,
  }
}

describe('PublishService on a Loro working copy', () => {
  it('publishes a checkpoint that is not the working copy head', async () => {
    const { create, payload } = harness({ crdt: true })

    await create(false, undefined, 'checkpoint-1')

    expect(payload()).toMatchObject({
      revisionId: 'checkpoint-1',
      snapshot: { title: 'Checkpoint title' },
    })
  })

  it('ignores the divergence confirmation for a working copy', async () => {
    const { branch, create, tasks } = harness({ crdt: true })
    branch.relationToPublished = 'diverged'

    await create(false, undefined, 'checkpoint-1')

    expect(tasks.createTask).toHaveBeenCalled()
  })

  it('rejects a revision from another document', async () => {
    const { create } = harness({ crdt: true })

    await expect(
      create(false, undefined, 'unknown-revision'),
    ).rejects.toMatchObject({ code: AppErrorCode.CONTENT_REVISION_NOT_FOUND })
  })

  it('still requires the head revision for a Markdown branch', async () => {
    const { create } = harness()

    await expect(
      create(false, undefined, 'checkpoint-1'),
    ).rejects.toMatchObject({ code: AppErrorCode.DRAFT_HEAD_CONFLICT })
  })
})

describe('PublishService tree selection', () => {
  it('requires confirmation when publishing a branch from an older base', async () => {
    const { branch, create, tasks } = harness()
    branch.relationToPublished = 'diverged'

    await expect(create()).rejects.toBeInstanceOf(BadRequestException)
    expect(tasks.createTask).not.toHaveBeenCalled()
  })

  it('freezes the explicitly confirmed branch revision', async () => {
    const { branch, create, payload } = harness()
    branch.relationToPublished = 'diverged'

    await create(true)
    branch.headRevision.title = 'Later edit'
    branch.headRevisionId = 'revision-3'

    expect(payload()).toMatchObject({
      branchId: 'branch-1',
      expectedPublishedRevisionId: 'published-1',
      revisionId: 'revision-2',
      snapshot: { title: 'Selected title' },
    })
  })

  it('publishes the frozen revision while newer work remains on the branch', async () => {
    const { branch, create, drafts, posts, run } = harness()
    await create()
    branch.headRevisionId = 'revision-3'
    branch.headRevision.title = 'Later edit'

    const setResult = await run()

    expect(posts.updateById).toHaveBeenCalledWith(
      'post-1',
      expect.objectContaining({ title: 'Selected title' }),
    )
    expect(drafts.recordPublication).toHaveBeenCalledWith(
      'document-1',
      'revision-2',
      'published-1',
    )
    expect(setResult).toHaveBeenLastCalledWith(
      expect.objectContaining({ newerDraftChanges: true }),
    )
  })

  it('stops when the published pointer changes before the task runs', async () => {
    const { branch, create, posts, run } = harness()
    await create()
    branch.document.publishedRevisionId = 'published-by-other-task'

    const error = await run().catch((reason) => reason)

    expect(error).toBeInstanceOf(AppException)
    expect(error.code).toBe(AppErrorCode.PUBLISHED_REVISION_CHANGED)
    expect(posts.updateById).not.toHaveBeenCalled()
  })

  it('reuses the document-linked article when retrying a first publish', async () => {
    const { create, payload, posts, run } = harness()
    await create()
    payload().refId = null

    await run()

    expect(posts.findById).toHaveBeenCalledWith('post-1')
    expect(posts.create).not.toHaveBeenCalled()
  })
})

describe('PublishService AI resource modes', () => {
  it('waits for sync resources before publishing and starts async ones after', async () => {
    const { create, order, run } = harness({ online: false })
    await create(false, [
      { mode: 'async', resource: 'insights' },
      { mode: 'sync', resource: 'summary' },
    ])

    await run()

    expect(order).toEqual([
      'summary',
      'wait:task-summary',
      'publish',
      'insights',
    ])
  })

  it('keeps the article published when an async resource fails to start', async () => {
    const { aiTasks, create, order, run } = harness({ online: false })
    aiTasks.createTranslationTask.mockRejectedValueOnce(new Error('quota'))
    await create(false, [{ mode: 'async', resource: 'translation' }])

    const setResult = await run()

    expect(order).toEqual(['publish'])
    expect(setResult).toHaveBeenLastCalledWith(
      expect.objectContaining({ articleCommitted: true }),
    )
  })

  it('treats legacy resource names as sync', async () => {
    const { create, order, payload, run } = harness({ online: false })
    await create()
    payload().aiResources = ['summary'] as never

    await run()

    expect(order).toEqual(['summary', 'wait:task-summary', 'publish'])
  })

  it('cancels only sync tasks when the publish is aborted', async () => {
    const { aiTasks, create, run, tasks } = harness({ online: false })
    const controller = new AbortController()
    tasks.getTask.mockImplementation(async (id: string) => {
      controller.abort()
      return { id, status: TaskStatus.Running }
    })
    await create(false, [
      { mode: 'sync', resource: 'summary' },
      { mode: 'async', resource: 'insights' },
    ])

    await expect(run(controller.signal)).rejects.toThrow()

    expect(tasks.cancelTask).toHaveBeenCalledWith('task-summary')
    expect(aiTasks.createInsightsTask).not.toHaveBeenCalled()
  })
})

describe('PublishService AI resource memory', () => {
  const remembered: PublishAiResourceRequest[] = [
    { mode: 'async', resource: 'summary' },
  ]

  it('reuses the last publish choices when the request omits them', async () => {
    const { branch, create, payload } = harness()
    branch.document.publishAiResources = remembered

    await create()

    expect(payload().aiResources).toEqual(remembered)
  })

  it('lets an explicit empty list override the remembered choices', async () => {
    const { branch, create, payload } = harness()
    branch.document.publishAiResources = remembered

    await create(false, [])

    expect(payload().aiResources).toEqual([])
  })

  it('remembers the choices once the publish finishes', async () => {
    const { create, drafts, run } = harness()
    await create(false, remembered)

    await run()

    expect(drafts.setPublishAiResources).toHaveBeenCalledWith(
      'document-1',
      remembered,
    )
  })

  it('keeps the remembered choices when the publish skips AI', async () => {
    const { branch, create, drafts, run } = harness()
    await create(false, [], branch.headRevisionId, false)

    await run()

    expect(drafts.setPublishAiResources).not.toHaveBeenCalled()
  })
})

describe('CreatePublishJobSchema aiResources', () => {
  const base = {
    branchId: '1',
    expectedPublishedRevisionId: null,
    revisionId: '2',
  }

  it('normalises legacy names to sync and drops duplicates', () => {
    expect(
      CreatePublishJobSchema.parse({
        ...base,
        aiResources: ['summary', { mode: 'async', resource: 'summary' }, 'tts'],
      }).aiResources,
    ).toEqual([
      { mode: 'sync', resource: 'summary' },
      { mode: 'sync', resource: 'tts' },
    ])
  })

  it('leaves aiResources undefined when omitted', () => {
    expect(CreatePublishJobSchema.parse(base).aiResources).toBeUndefined()
  })

  it('remembers AI choices unless told otherwise', () => {
    expect(CreatePublishJobSchema.parse(base).rememberAiResources).toBe(true)
  })
})

describe('PublishService note fields', () => {
  it('hands the scheduled public time to the note as a Date', async () => {
    const { branch, create, notes, run } = harness()
    branch.document.refType = DraftRefType.Note
    branch.headRevision.typeSpecificData = {
      publicAt: '2027-01-01T00:00:00.000Z',
    } as never

    await create()
    await run()

    const data = notes.updateById.mock.calls[0][1] as { publicAt: unknown }
    expect(data.publicAt).toBeInstanceOf(Date)
    expect((data.publicAt as Date).toISOString()).toBe(
      '2027-01-01T00:00:00.000Z',
    )
  })
})

describe('PublishService first publication', () => {
  it('stages a new article silently and announces it once it goes live', async () => {
    const { branch, create, posts, run } = harness()
    branch.document.refId = null as never
    branch.document.publishedRevisionId = null as never
    posts.create.mockResolvedValue({ id: 'post-1', isPublished: false })

    await create()
    await run()

    expect(posts.create).toHaveBeenCalledWith(
      expect.objectContaining({ isPublished: false }),
      { silent: true },
    )
    expect(posts.updateById).toHaveBeenLastCalledWith(
      'post-1',
      { isPublished: true },
      { firstPublish: true },
    )
  })

  it('treats a retry of a failed first publication as a first publication', async () => {
    const { branch, create, payload, posts, run } = harness({ online: false })
    branch.document.publishedRevisionId = null as never

    await create()
    await run()

    expect(payload().operation).toBe('first-publish')
    expect(posts.updateById).toHaveBeenLastCalledWith(
      'post-1',
      { isPublished: true },
      { firstPublish: true },
    )
  })

  it('republishes an article that was published before', async () => {
    const { create, payload, posts, run } = harness({ online: false })

    await create()
    await run()

    expect(payload().operation).toBe('republish')
    expect(posts.updateById).toHaveBeenLastCalledWith(
      'post-1',
      { isPublished: true },
      { firstPublish: false },
    )
  })
})
