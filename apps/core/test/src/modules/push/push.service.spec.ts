import {
  COMMENT_CREATED_EVENT,
  COMMENT_REPLIED_EVENT,
  CONTENT_PUBLISHED_EVENT,
} from '@mx-space/push-protocol'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { BusinessEvents, EventScope } from '~/constants/business-event.constant'
import type { CommentRepository } from '~/modules/comment/comment.repository'
import type { ConfigsService } from '~/modules/configs/configs.service'
import type { OwnerService } from '~/modules/owner/owner.service'
import type { PushRepository } from '~/modules/push/push.repository'
import { PushService } from '~/modules/push/push.service'
import {
  configuredPushRelayOrigins,
  resolveAllowedPushRelayOrigin,
} from '~/modules/push/push-relay-origin'
import type { DatabaseService } from '~/processors/database/database.service'
import type { EventManagerService } from '~/processors/helper/helper.event.service'

describe('PushService', () => {
  let handler:
    ((event: BusinessEvents, data: any, scope: EventScope) => void) | undefined
  const repository = {
    listEnabledSources: vi.fn(),
    enqueueDelivery: vi.fn(),
    claimDueDeliveries: vi.fn(),
    findSourceByRelayUrl: vi.fn(),
    saveActivation: vi.fn(),
  }
  const configs = { get: vi.fn() }
  const events = {
    registerHandler: vi.fn((next) => {
      handler = next
      return vi.fn()
    }),
  }
  const commentRepository = {
    findById: vi.fn(),
  }
  const database = {
    findGlobalById: vi.fn(),
  }
  const owner = {
    getOwner: vi.fn(),
  }
  const originalRelayOrigins = process.env.MX_PUSH_RELAY_ORIGINS

  const createService = () =>
    new PushService(
      repository as unknown as PushRepository,
      configs as unknown as ConfigsService,
      events as unknown as EventManagerService,
      commentRepository as unknown as CommentRepository,
      database as unknown as DatabaseService,
      owner as unknown as OwnerService,
    )

  const flushHandler = async () => {
    await vi.waitFor(() =>
      expect(repository.enqueueDelivery.mock.calls.length).toBeGreaterThan(0),
    )
  }

  beforeEach(() => {
    vi.clearAllMocks()
    handler = undefined
    process.env.MX_PUSH_RELAY_ORIGINS = 'https://push.example.com'
    repository.listEnabledSources.mockResolvedValue([
      {
        id: 'local-source',
        relayUrl: 'https://push.example.com',
        remoteSourceId: 'remote-source',
        sourceSecret: 'encrypted',
        eventEndpoint: 'https://push.example.com/v1/webhooks/mx-core',
        enabled: true,
      },
    ])
    repository.enqueueDelivery.mockResolvedValue('delivery-1')
    repository.claimDueDeliveries.mockResolvedValue([])
    commentRepository.findById.mockResolvedValue(null)
    database.findGlobalById.mockResolvedValue(null)
    owner.getOwner.mockResolvedValue({ name: 'Innei' })
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    if (originalRelayOrigins === undefined) {
      delete process.env.MX_PUSH_RELAY_ORIGINS
    } else {
      process.env.MX_PUSH_RELAY_ORIGINS = originalRelayOrigins
    }
  })

  it('projects a post-spam admin comment event without visitor fields', async () => {
    const service = createService()
    service.onModuleInit()
    handler?.(
      BusinessEvents.COMMENT_CREATE,
      {
        id: '123',
        createdAt: new Date('2026-08-07T12:00:00.000Z'),
        author: 'Visitor',
        mail: 'visitor@example.com',
        text: 'private body',
        ip: '192.0.2.1',
      },
      EventScope.TO_SYSTEM_ADMIN,
    )

    await vi.waitFor(() =>
      expect(repository.enqueueDelivery).toHaveBeenCalledOnce(),
    )
    const event = repository.enqueueDelivery.mock.calls[0]![0].event
    expect(event).toMatchObject({
      id: 'comment.created:123',
      type: COMMENT_CREATED_EVENT,
      subject: 'comment/123',
      data: { resource_id: '123', resource_type: 'comment' },
    })
    expect(Object.keys(event.data)).toEqual(['resource_id', 'resource_type'])
    expect(JSON.stringify(event)).not.toContain('private body')
    service.onModuleDestroy()
  })

  it('ignores visitor-only broadcasts and owner replies for admin comment.created', async () => {
    const service = createService()
    service.onModuleInit()
    handler?.(BusinessEvents.COMMENT_CREATE, { id: '1' }, EventScope.TO_VISITOR)
    handler?.(
      BusinessEvents.COMMENT_CREATE,
      { id: '2', isOwnerReply: true },
      EventScope.TO_SYSTEM_ADMIN,
    )
    await new Promise((resolve) => setTimeout(resolve, 0))
    expect(repository.enqueueDelivery).not.toHaveBeenCalled()
  })

  it('projects public post title, summary, and route metadata', async () => {
    database.findGlobalById.mockResolvedValue({
      type: 'post',
      document: {
        id: 'post-1',
        title: 'Public title',
        summary: 'Public summary.',
        slug: 'public-title',
        isPublished: true,
        category: { slug: 'journal' },
      },
    })
    const service = createService()
    service.onModuleInit()
    handler?.(
      BusinessEvents.POST_CREATE,
      { id: 'post-1', text: 'private body' },
      EventScope.TO_SYSTEM_VISITOR,
    )

    await flushHandler()
    const event = repository.enqueueDelivery.mock.calls[0]![0].event
    expect(event).toMatchObject({
      id: 'content.published:post:post-1',
      type: CONTENT_PUBLISHED_EVENT,
      subject: 'post/post-1',
      data: {
        resource_id: 'post-1',
        resource_type: 'post',
        display_title: 'Public title',
        summary: 'Public summary.',
        target_path: '/posts/journal/public-title',
      },
    })
    expect(JSON.stringify(event)).not.toContain('private body')
    service.onModuleDestroy()
  })

  it('adds owner name and https cover to published posts', async () => {
    database.findGlobalById.mockResolvedValue({
      type: 'post',
      document: {
        id: 'post-1',
        title: 'Public title',
        slug: 'public-title',
        isPublished: true,
        category: { slug: 'tech' },
        meta: { cover: 'https://object.innei.in/cover.png' },
      },
    })
    const service = createService()
    service.onModuleInit()
    handler?.(
      BusinessEvents.POST_CREATE,
      { id: 'post-1' },
      EventScope.TO_SYSTEM_VISITOR,
    )

    await flushHandler()
    const { data } = repository.enqueueDelivery.mock.calls[0]![0].event
    expect(data).toMatchObject({
      owner_name: 'Innei',
      cover_url: 'https://object.innei.in/cover.png',
    })
    expect(data).not.toHaveProperty('weather')
    expect(data).not.toHaveProperty('mood')
    service.onModuleDestroy()
  })

  it('drops cover urls the relay would reject for length', async () => {
    database.findGlobalById.mockResolvedValue({
      type: 'post',
      document: {
        id: 'post-1',
        title: 'Public title',
        slug: 'public-title',
        isPublished: true,
        category: { slug: 'tech' },
        meta: { cover: `https://object.innei.in/${'a'.repeat(2048)}.png` },
      },
    })
    const service = createService()
    service.onModuleInit()
    handler?.(
      BusinessEvents.POST_CREATE,
      { id: 'post-1' },
      EventScope.TO_SYSTEM_VISITOR,
    )

    await flushHandler()
    const { data } = repository.enqueueDelivery.mock.calls[0]![0].event
    expect(data).toMatchObject({ owner_name: 'Innei' })
    expect(data).not.toHaveProperty('cover_url')
    service.onModuleDestroy()
  })

  it('adds weather and mood to published notes and drops non-https covers', async () => {
    database.findGlobalById.mockResolvedValue({
      type: 'note',
      document: {
        id: 'note-1',
        title: '十月未央',
        nid: 221,
        isPublished: true,
        hasPassword: false,
        publicAt: null,
        weather: '秋',
        mood: '五味杂陈',
        meta: { cover: 'http://object.innei.in/cover.png' },
      },
    })
    const service = createService()
    service.onModuleInit()
    handler?.(
      BusinessEvents.NOTE_CREATE,
      { id: 'note-1' },
      EventScope.TO_SYSTEM_VISITOR,
    )

    await flushHandler()
    const { data } = repository.enqueueDelivery.mock.calls[0]![0].event
    expect(data).toMatchObject({
      owner_name: 'Innei',
      weather: '秋',
      mood: '五味杂陈',
    })
    expect(data).not.toHaveProperty('cover_url')
    service.onModuleDestroy()
  })

  it.each([
    {
      event: BusinessEvents.POST_CREATE,
      resolvedType: 'post',
      subject: 'post/post-1',
    },
    {
      event: BusinessEvents.NOTE_CREATE,
      resolvedType: 'note',
      subject: 'note/post-1',
    },
  ])(
    'enqueues content.published on $event',
    async ({ event, resolvedType, subject }) => {
      database.findGlobalById.mockResolvedValue({
        type: resolvedType,
        document: {
          id: 'post-1',
          title: 'Published later',
          slug: 'published-later',
          nid: 7,
          isPublished: true,
          hasPassword: false,
          publicAt: null,
          category: { slug: 'journal' },
        },
      })
      const service = createService()
      service.onModuleInit()
      handler?.(event, { id: 'post-1' }, EventScope.TO_SYSTEM_VISITOR)

      await flushHandler()
      expect(repository.enqueueDelivery.mock.calls[0]![0].event).toMatchObject({
        id: `content.published:${resolvedType}:post-1`,
        subject,
      })
      service.onModuleDestroy()
    },
  )

  it.each([
    { event: BusinessEvents.POST_REPUBLISH, resolvedType: 'post' },
    { event: BusinessEvents.NOTE_REPUBLISH, resolvedType: 'note' },
  ])(
    'does not notify readers again on $event',
    async ({ event, resolvedType }) => {
      database.findGlobalById.mockResolvedValue({
        type: resolvedType,
        document: {
          id: 'post-1',
          title: 'Published later',
          slug: 'published-later',
          nid: 7,
          isPublished: true,
          hasPassword: false,
          publicAt: null,
          category: { slug: 'journal' },
        },
      })
      const service = createService()
      service.onModuleInit()
      handler?.(event, { id: 'post-1' }, EventScope.TO_SYSTEM_VISITOR)

      await new Promise((resolve) => setTimeout(resolve, 20))
      expect(repository.enqueueDelivery).not.toHaveBeenCalled()
      service.onModuleDestroy()
    },
  )

  it.each([
    {
      type: 'unpublished post',
      event: BusinessEvents.POST_CREATE,
      resolvedType: 'post',
      document: {
        title: 'Draft title',
        summary: 'Draft summary.',
        slug: 'draft',
        isPublished: false,
        category: { slug: 'journal' },
      },
    },
    {
      type: 'unpublished note',
      event: BusinessEvents.NOTE_CREATE,
      resolvedType: 'note',
      document: {
        title: 'Draft note',
        summary: 'Draft summary.',
        nid: 42,
        isPublished: false,
        hasPassword: false,
        publicAt: null,
      },
    },
    {
      type: 'password-protected note',
      event: BusinessEvents.NOTE_CREATE,
      resolvedType: 'note',
      document: {
        title: 'Protected note',
        summary: 'Protected summary.',
        nid: 42,
        isPublished: true,
        hasPassword: true,
        publicAt: null,
      },
    },
    {
      type: 'future note',
      event: BusinessEvents.NOTE_CREATE,
      resolvedType: 'note',
      document: {
        title: 'Scheduled note',
        summary: 'Scheduled summary.',
        nid: 42,
        isPublished: true,
        hasPassword: false,
        publicAt: new Date('2099-01-01T00:00:00.000Z'),
      },
    },
  ] as const)(
    'does not publish a $type',
    async ({ event, resolvedType, document }) => {
      database.findGlobalById.mockResolvedValue({
        type: resolvedType,
        document,
      })
      const service = createService()
      service.onModuleInit()

      handler?.(event, { id: 'private-content' }, EventScope.TO_SYSTEM_VISITOR)
      await new Promise((resolve) => setTimeout(resolve, 0))

      expect(repository.enqueueDelivery).not.toHaveBeenCalled()
      service.onModuleDestroy()
    },
  )

  it('publishes content without a summary', async () => {
    database.findGlobalById.mockResolvedValue({
      type: 'note',
      document: {
        title: 'Title',
        nid: 42,
        isPublished: true,
        hasPassword: false,
        publicAt: null,
      },
    })
    const service = createService()
    service.onModuleInit()
    handler?.(
      BusinessEvents.NOTE_CREATE,
      { id: 'content-1' },
      EventScope.TO_SYSTEM_VISITOR,
    )
    await flushHandler()
    expect(
      repository.enqueueDelivery.mock.calls[0]![0].event.data,
    ).not.toHaveProperty('summary')
    service.onModuleDestroy()
  })

  it('does not publish content events without a visitor scope', async () => {
    const service = createService()
    service.onModuleInit()
    handler?.(
      BusinessEvents.POST_CREATE,
      { id: 'post-hidden' },
      EventScope.TO_SYSTEM_ADMIN,
    )
    await new Promise((resolve) => setTimeout(resolve, 0))
    expect(repository.enqueueDelivery).not.toHaveBeenCalled()
  })

  it('emits comment.replied for a visitor-scope reply to a different reader', async () => {
    commentRepository.findById.mockResolvedValue({
      id: 'parent-1',
      readerId: 'reader-parent',
    })
    database.findGlobalById.mockResolvedValue({
      type: 'post',
      document: { id: 'post-1', title: 'Public post', isPublished: true },
    })
    const service = createService()
    service.onModuleInit()
    handler?.(
      BusinessEvents.COMMENT_CREATE,
      {
        id: '456',
        parentCommentId: 'parent-1',
        readerId: 'reader-child',
        author: 'Reply author',
        avatar: 'https://cdn.example.com/avatar.png',
        refId: 'post-1',
        text: '**暂时**还不行 ![图](https://a.b/c.png)',
        createdAt: new Date('2026-08-07T12:00:00.000Z'),
      },
      EventScope.TO_VISITOR,
    )

    await flushHandler()
    expect(commentRepository.findById).toHaveBeenCalledWith('parent-1')
    const event = repository.enqueueDelivery.mock.calls[0]![0].event
    expect(event).toMatchObject({
      id: 'comment.replied:456',
      type: COMMENT_REPLIED_EVENT,
      subject: 'comment/456',
      data: {
        resource_id: '456',
        resource_type: 'comment',
        recipient_reader_id: 'reader-parent',
        sender_id: 'reader-child',
        sender_name: 'Reply author',
        sender_avatar_url: 'https://cdn.example.com/avatar.png',
        target_title: 'Public post',
        target_path: '/comments/post-1',
        reply_excerpt: '暂时还不行 \uE000',
      },
    })
    expect(JSON.stringify(event)).not.toContain('https://a.b/c.png')
    service.onModuleDestroy()
  })

  it('does not emit a reply that reveals an unpublished target title', async () => {
    commentRepository.findById.mockResolvedValue({
      id: 'parent-1',
      readerId: 'reader-parent',
    })
    database.findGlobalById.mockResolvedValue({
      type: 'post',
      document: {
        id: 'post-private',
        title: 'Private target',
        isPublished: false,
      },
    })
    const service = createService()
    service.onModuleInit()

    handler?.(
      BusinessEvents.COMMENT_CREATE,
      {
        id: 'private-reply',
        parentCommentId: 'parent-1',
        readerId: 'reader-child',
        author: 'Reply author',
        refId: 'post-private',
      },
      EventScope.TO_VISITOR,
    )
    await new Promise((resolve) => setTimeout(resolve, 0))

    expect(repository.enqueueDelivery).not.toHaveBeenCalled()
    service.onModuleDestroy()
  })

  it('skips reply events for self-replies, guest parents, missing parents, and roots', async () => {
    const service = createService()
    service.onModuleInit()

    commentRepository.findById.mockResolvedValue({
      id: 'parent-self',
      readerId: 'reader-1',
    })
    handler?.(
      BusinessEvents.COMMENT_CREATE,
      { id: 'self', parentCommentId: 'parent-self', readerId: 'reader-1' },
      EventScope.TO_VISITOR,
    )

    commentRepository.findById.mockResolvedValue({
      id: 'parent-guest',
      readerId: null,
    })
    handler?.(
      BusinessEvents.COMMENT_CREATE,
      { id: 'guest', parentCommentId: 'parent-guest', readerId: 'reader-1' },
      EventScope.TO_VISITOR,
    )

    commentRepository.findById.mockResolvedValue(null)
    handler?.(
      BusinessEvents.COMMENT_CREATE,
      {
        id: 'missing',
        parentCommentId: 'missing-parent',
        readerId: 'reader-1',
      },
      EventScope.TO_VISITOR,
    )

    handler?.(
      BusinessEvents.COMMENT_CREATE,
      { id: 'root', readerId: 'reader-1' },
      EventScope.TO_VISITOR,
    )

    await new Promise((resolve) => setTimeout(resolve, 0))
    expect(repository.enqueueDelivery).not.toHaveBeenCalled()
  })

  it('keeps admin comment.created when a reply is also broadcast to visitors', async () => {
    commentRepository.findById.mockResolvedValue({
      id: 'parent-1',
      readerId: 'reader-parent',
    })
    database.findGlobalById.mockResolvedValue({
      type: 'post',
      document: { id: 'post-1', title: 'Public post', isPublished: true },
    })
    const service = createService()
    service.onModuleInit()
    const payload = {
      id: '789',
      parentCommentId: 'parent-1',
      readerId: 'reader-child',
      author: 'Reply author',
      refId: 'post-1',
      createdAt: new Date('2026-08-07T12:00:00.000Z'),
    }
    handler?.(
      BusinessEvents.COMMENT_CREATE,
      payload,
      EventScope.TO_SYSTEM_ADMIN,
    )
    handler?.(BusinessEvents.COMMENT_CREATE, payload, EventScope.TO_VISITOR)

    await vi.waitFor(() =>
      expect(repository.enqueueDelivery).toHaveBeenCalledTimes(2),
    )
    const types = repository.enqueueDelivery.mock.calls.map(
      (call) => call[0].event.type,
    )
    expect(types).toEqual([COMMENT_CREATED_EVENT, COMMENT_REPLIED_EVENT])
    service.onModuleDestroy()
  })

  it('does not emit a duplicate reply when the same visitor-inclusive broadcast also targets admin', async () => {
    commentRepository.findById.mockResolvedValue({
      id: 'parent-1',
      readerId: 'reader-parent',
    })
    database.findGlobalById.mockResolvedValue({
      type: 'post',
      document: { id: 'post-1', title: 'Public post', isPublished: true },
    })
    const service = createService()
    service.onModuleInit()
    handler?.(
      BusinessEvents.COMMENT_CREATE,
      {
        id: '790',
        parentCommentId: 'parent-1',
        readerId: 'reader-child',
        author: 'Reply author',
        refId: 'post-1',
        createdAt: new Date('2026-08-07T12:00:00.000Z'),
      },
      EventScope.ALL,
    )

    await vi.waitFor(() =>
      expect(repository.enqueueDelivery).toHaveBeenCalledTimes(2),
    )
    const replied = repository.enqueueDelivery.mock.calls.filter(
      (call) => call[0].event.type === COMMENT_REPLIED_EVENT,
    )
    expect(replied).toHaveLength(1)
    service.onModuleDestroy()
  })

  it('projects an enriched thinking with owner verb and compact fact', async () => {
    const url = 'https://www.themoviedb.org/tv/285838'
    const service = createService()
    service.onModuleInit()
    handler?.(
      BusinessEvents.RECENTLY_CREATE,
      {
        id: 'think-1',
        content: `今晚重看了一遍。\n\n${url}`,
        enrichments: {
          [url]: {
            title: '新世紀エヴァンゲリオン',
            url,
            category: 'media',
            subtype: 'tv',
            publishedAt: '1995-10-04',
            fetchedAt: '2026-08-25T00:00:00.000Z',
          },
        },
        createdAt: new Date('2026-08-07T12:00:00.000Z'),
      },
      EventScope.TO_SYSTEM_VISITOR,
    )

    await flushHandler()
    expect(repository.enqueueDelivery.mock.calls[0]![0].event.data).toEqual({
      resource_id: 'think-1',
      resource_type: 'recently',
      target_path: '/thinking/think-1',
      kind: 'enriched',
      owner_name: 'Innei',
      verb: 'watched',
      work_title: '新世紀エヴァンゲリオン',
      description: '今晚重看了一遍。',
      fact_type: 'tv',
      fact_year: '1995',
    })
    service.onModuleDestroy()
  })

  it('projects plain thinking as owner plus first line', async () => {
    const service = createService()
    service.onModuleInit()
    handler?.(
      BusinessEvents.RECENTLY_CREATE,
      {
        id: 'think-2',
        content: '下午的光把桌面切成两半。\n\n键盘声比想法先到。',
        createdAt: new Date('2026-08-07T12:00:00.000Z'),
      },
      EventScope.TO_SYSTEM_VISITOR,
    )

    await flushHandler()
    expect(repository.enqueueDelivery.mock.calls[0]![0].event.data).toEqual({
      resource_id: 'think-2',
      resource_type: 'recently',
      target_path: '/thinking/think-2',
      kind: 'plain',
      owner_name: 'Innei',
      text: '下午的光把桌面切成两半。',
      summary: '键盘声比想法先到。',
    })
    service.onModuleDestroy()
  })

  it('does not publish a bare unresolved thinking URL', async () => {
    const service = createService()
    service.onModuleInit()
    handler?.(
      BusinessEvents.RECENTLY_CREATE,
      {
        id: 'think-url',
        content: 'https://example.com/x',
        createdAt: new Date('2026-08-07T12:00:00.000Z'),
      },
      EventScope.TO_SYSTEM_VISITOR,
    )
    await new Promise((resolve) => setTimeout(resolve, 0))
    expect(repository.enqueueDelivery).not.toHaveBeenCalled()
    service.onModuleDestroy()
  })

  it('does not publish thinking without an owner name', async () => {
    owner.getOwner.mockResolvedValue({ name: '' })
    const service = createService()
    service.onModuleInit()
    handler?.(
      BusinessEvents.RECENTLY_CREATE,
      {
        id: 'think-anon',
        content: '下午的光把桌面切成两半。',
        createdAt: new Date('2026-08-07T12:00:00.000Z'),
      },
      EventScope.TO_SYSTEM_VISITOR,
    )
    await new Promise((resolve) => setTimeout(resolve, 0))
    expect(repository.enqueueDelivery).not.toHaveBeenCalled()
    service.onModuleDestroy()
  })

  const stubClaim = () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        source_id: 'src_remote',
        source_secret: 's'.repeat(32),
        binding_id: 'bnd_remote',
        installation_id: 'inst_1',
        event_endpoint: 'https://push.example.com/v1/webhooks/mx-core',
      }),
    })
    vi.stubGlobal('fetch', fetchMock)
    repository.findSourceByRelayUrl.mockResolvedValue(null)
    repository.saveActivation.mockResolvedValue({ id: 'bnd_local' })
    configs.get.mockResolvedValue({
      serverUrl: 'https://core.example.com',
      webUrl: 'https://web.example.com',
    })
    return fetchMock
  }

  const activationInput = {
    relayUrl: 'https://push.example.com',
    activationTicket: 't'.repeat(32),
  }

  it('claims anonymously and answers with the relay binding id', async () => {
    const fetchMock = stubClaim()

    const service = createService()
    await expect(service.activate(undefined, activationInput)).resolves.toEqual(
      {
        enabled: true,
        relayUrl: 'https://push.example.com',
        bindingId: 'bnd_remote',
      },
    )

    expect(fetchMock).toHaveBeenCalledOnce()
    const [, init] = fetchMock.mock.calls[0]!
    expect(JSON.parse(String(init.body))).toEqual({
      ticket: 't'.repeat(32),
      owner_authorized: false,
      source_origin: 'https://core.example.com',
      source_label: 'core.example.com',
    })
    expect(repository.saveActivation).toHaveBeenCalledWith(
      expect.objectContaining({
        readerId: null,
        remoteBindingId: 'bnd_remote',
      }),
    )
  })

  it('associates the claim with the reader that owns the current session', async () => {
    const fetchMock = stubClaim()

    const service = createService()
    await expect(
      service.activate('reader-1', activationInput),
    ).resolves.toMatchObject({ bindingId: 'bnd_remote' })

    expect(JSON.parse(String(fetchMock.mock.calls[0]![1].body))).toEqual({
      ticket: 't'.repeat(32),
      owner_authorized: false,
      source_origin: 'https://core.example.com',
      source_label: 'core.example.com',
      reader_id: 'reader-1',
    })
    expect(repository.saveActivation).toHaveBeenCalledWith(
      expect.objectContaining({ readerId: 'reader-1' }),
    )
  })

  it('clears the reader association when the same device reactivates logged out', async () => {
    const fetchMock = stubClaim()
    const service = createService()

    await service.activate('reader-1', activationInput)
    await service.activate(undefined, activationInput)

    expect(
      JSON.parse(String(fetchMock.mock.calls[1]![1].body)),
    ).not.toHaveProperty('reader_id')
    expect(repository.saveActivation).toHaveBeenLastCalledWith(
      expect.objectContaining({ readerId: null }),
    )
  })

  it('never asks the relay to overwrite device-owned preferences', async () => {
    const fetchMock = stubClaim()

    const service = createService()
    await service.activate('reader-1', activationInput)

    expect(String(fetchMock.mock.calls[0]![1].body)).not.toContain(
      'preferences',
    )
  })

  it('drops the reader-scoped operations Relay device endpoints now own', () => {
    const service = createService() as unknown as Record<string, unknown>
    for (const removed of [
      'status',
      'getPreferences',
      'updatePreferences',
      'deactivate',
    ]) {
      expect(service[removed]).toBeUndefined()
    }
  })
})

describe('Push Relay origin policy', () => {
  it('returns the configured origin instead of the request value', () => {
    const env = {
      NODE_ENV: 'production',
      MX_PUSH_RELAY_ORIGINS:
        'https://push.example.com, https://push-backup.example.com',
    }

    expect(resolveAllowedPushRelayOrigin('https://push.example.com', env)).toBe(
      'https://push.example.com',
    )
    expect(configuredPushRelayOrigins(env)).toEqual([
      'https://push.example.com',
      'https://push-backup.example.com',
    ])
  })

  it('rejects unconfigured and insecure production destinations', () => {
    const env = {
      NODE_ENV: 'production',
      MX_PUSH_RELAY_ORIGINS: 'https://push.example.com',
    }

    expect(() =>
      resolveAllowedPushRelayOrigin('https://metadata.example.net', env),
    ).toThrow('Push Relay origin is not allowed')
    expect(() =>
      resolveAllowedPushRelayOrigin('http://127.0.0.1:8787', env),
    ).toThrow('Push Relay origins must use HTTPS in production')
  })

  it('provides explicit loopback defaults only outside production', () => {
    expect(configuredPushRelayOrigins({ NODE_ENV: 'production' })).toEqual([])
    expect(configuredPushRelayOrigins({ NODE_ENV: 'development' })).toContain(
      'http://localhost:8787',
    )
  })
})
