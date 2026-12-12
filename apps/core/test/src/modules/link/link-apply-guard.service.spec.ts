import { redisHelper } from 'test/helper/redis-mock.helper'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { LinkApplyGuardService } from '~/modules/link/link-apply-guard.service'

vi.mock('~/global/env.global', async (importOriginal) => {
  const actual = await importOriginal<typeof import('~/global/env.global')>()
  return { ...actual, isDev: false }
})
import { LinkState } from '~/modules/link/link.types'

type Options = {
  aiReview?: boolean
  pending?: number
  health?: { status: number | 'ERROR'; message?: string }
  aiOutput?: { isSpam: boolean; hasSensitiveContent: boolean } | Error
}

const application = {
  url: 'https://friend.example',
  name: 'Friend',
  description: 'A personal blog',
  author: 'Alice',
}

async function createGuard(options: Options = {}) {
  const helper = await redisHelper
  const configs = {
    friendLinkOptions: {
      allowApply: true,
      allowSubPath: false,
      enableAvatarInternalization: true,
      aiReview: options.aiReview ?? false,
    },
  }
  const configsService = {
    get: vi.fn(async (key: keyof typeof configs) => configs[key]),
  }
  const linkRepository = {
    countByState: vi.fn(async (state: LinkState) =>
      state === LinkState.Audit ? (options.pending ?? 0) : 0,
    ),
  }
  const linkHealthService = {
    check: vi.fn(async () => options.health ?? { status: 200 }),
  }
  const generateStructured = vi.fn(async () => {
    if (options.aiOutput instanceof Error) throw options.aiOutput
    return {
      output: options.aiOutput ?? { isSpam: false, hasSensitiveContent: false },
    }
  })
  const aiService = {
    getCommentReviewModel: vi.fn(async () => ({ generateStructured })),
  }
  const guard = new LinkApplyGuardService(
    configsService as any,
    helper.RedisService as any,
    linkRepository as any,
    linkHealthService as any,
    aiService as any,
  )
  return { guard, generateStructured, linkHealthService }
}

describe('LinkApplyGuardService', () => {
  beforeEach(async () => {
    const helper = await redisHelper
    await helper.RedisService.getClient().flushall()
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  describe('request checks', () => {

    it('allows five applications per IP per day and rejects the sixth', async () => {
      const { guard } = await createGuard()

      for (let i = 0; i < 5; i++) {
        await guard.assertRequestAllowed('2.2.2.2')
      }
      await expect(
        guard.assertRequestAllowed('2.2.2.2'),
      ).rejects.toMatchObject({ code: 'LINK_APPLY_RATE_LIMITED' })
      await expect(
        guard.assertRequestAllowed('3.3.3.3'),
      ).resolves.toBeUndefined()
    })

    it('expires the per-IP counter after a day', async () => {
      const helper = await redisHelper
      const { guard } = await createGuard()

      await guard.assertRequestAllowed('2.2.2.2')

      const keys = await helper.RedisService.getClient().keys('*link_apply_ip*')
      expect(keys).toHaveLength(1)
      const ttl = await helper.RedisService.getClient().ttl(keys[0])
      expect(ttl).toBeGreaterThan(86_000)
      expect(ttl).toBeLessThanOrEqual(86_400)
    })

    it('stops accepting applications once 20 are awaiting review', async () => {
      const full = await createGuard({ pending: 20 })
      await expect(
        full.guard.assertRequestAllowed('4.4.4.4'),
      ).rejects.toMatchObject({ code: 'LINK_APPLY_QUEUE_FULL' })

      const open = await createGuard({ pending: 19 })
      await expect(
        open.guard.assertRequestAllowed('4.4.4.4'),
      ).resolves.toBeUndefined()
    })

    it('does not spend the IP quota on a request rejected for a full queue', async () => {
      const full = await createGuard({ pending: 20 })
      for (let i = 0; i < 6; i++) {
        await full.guard
          .assertRequestAllowed('5.5.5.5')
          .catch(() => undefined)
      }

      const open = await createGuard({ pending: 0 })
      await expect(
        open.guard.assertRequestAllowed('5.5.5.5'),
      ).resolves.toBeUndefined()
    })
  })

  describe('site checks', () => {
    it.each([
      [{ status: 'ERROR' as const, message: 'getaddrinfo ENOTFOUND' }],
      [{ status: 404, message: 'HTTP 404' }],
    ])('rejects an unreachable site (%o)', async (health) => {
      const { guard } = await createGuard({ health })

      await expect(
        guard.assertSiteAcceptable(application),
      ).rejects.toMatchObject({ code: 'LINK_SITE_UNREACHABLE' })
    })

    it('accepts a reachable site when AI review is off without calling the model', async () => {
      const { guard, generateStructured, linkHealthService } =
        await createGuard({ aiOutput: { isSpam: true, hasSensitiveContent: false } })

      await expect(
        guard.assertSiteAcceptable(application),
      ).resolves.toBeUndefined()
      expect(linkHealthService.check).toHaveBeenCalledWith(
        'https://friend.example',
      )
      expect(generateStructured).not.toHaveBeenCalled()
    })

    it.each([
      [{ isSpam: true, hasSensitiveContent: false }],
      [{ isSpam: false, hasSensitiveContent: true }],
    ])('rejects an application the AI flags (%o)', async (aiOutput) => {
      const { guard } = await createGuard({ aiReview: true, aiOutput })

      await expect(
        guard.assertSiteAcceptable(application),
      ).rejects.toMatchObject({ code: 'LINK_APPLY_REJECTED' })
    })

    it('passes the application fields to the AI reviewer', async () => {
      const { guard, generateStructured } = await createGuard({
        aiReview: true,
      })

      await guard.assertSiteAcceptable(application)

      const [request] = generateStructured.mock.calls[0] as unknown as [
        { prompt: string },
      ]
      for (const value of Object.values(application)) {
        expect(request.prompt).toContain(value)
      }
    })

    it('lets the application through to manual review when the AI call fails', async () => {
      const { guard } = await createGuard({
        aiReview: true,
        aiOutput: new Error('model not configured'),
      })

      await expect(
        guard.assertSiteAcceptable(application),
      ).resolves.toBeUndefined()
    })
  })

  describe('avatar checks', () => {
    it.each([
      ['http://1.1.1.1/avatar.png'],
      ['https://127.0.0.1/avatar.png'],
      ['https://10.0.0.1/avatar.png'],
      ['https://[::1]/avatar.png'],
    ])('rejects an avatar that is not a public https URL (%s)', async (avatar) => {
      const { guard } = await createGuard()

      await expect(
        guard.assertSiteAcceptable({ ...application, avatar }),
      ).rejects.toMatchObject({ code: 'LINK_AVATAR_VALIDATION_FAILED' })
    })

    it('accepts a public https avatar and a missing avatar', async () => {
      const { guard } = await createGuard()

      await expect(
        guard.assertSiteAcceptable({
          ...application,
          avatar: 'https://1.1.1.1/avatar.png',
        }),
      ).resolves.toBeUndefined()
      await expect(
        guard.assertSiteAcceptable({ ...application, avatar: null }),
      ).resolves.toBeUndefined()
    })
  })

  describe('owner notification', () => {
    it('claims at most one owner email per hour', async () => {
      const helper = await redisHelper
      const { guard } = await createGuard()

      await expect(guard.claimOwnerNotification()).resolves.toBe(true)
      await expect(guard.claimOwnerNotification()).resolves.toBe(false)

      const keys = await helper.RedisService.getClient().keys(
        '*link_apply_owner_notify*',
      )
      const ttl = await helper.RedisService.getClient().ttl(keys[0])
      expect(ttl).toBeGreaterThan(3_500)
      expect(ttl).toBeLessThanOrEqual(3_600)
    })
  })
})
