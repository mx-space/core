import { redisHelper } from 'test/helper/redis-mock.helper'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { LinkApplyGuardService } from '~/modules/link/link-apply-guard.service'

vi.mock('~/global/env.global', async (importOriginal) => {
  const actual = await importOriginal<typeof import('~/global/env.global')>()
  return { ...actual, isDev: false }
})
import { LinkState } from '~/modules/link/link.types'

type Options = {
  turnstile?: { siteKey?: string; secretKey?: string }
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
    thirdPartyServiceIntegration: { turnstile: options.turnstile },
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

function mockTurnstileResponse(body: unknown) {
  const fetchMock = vi.fn(
    async () =>
      new Response(JSON.stringify(body), {
        headers: { 'content-type': 'application/json' },
      }),
  )
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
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
    it('accepts a request without a token when Turnstile is not configured', async () => {
      const fetchMock = mockTurnstileResponse({ success: false })
      const { guard } = await createGuard()

      await expect(
        guard.assertRequestAllowed('1.1.1.1', undefined),
      ).resolves.toBeUndefined()
      expect(fetchMock).not.toHaveBeenCalled()
    })

    it('requires a Turnstile token once both keys are configured', async () => {
      const fetchMock = mockTurnstileResponse({ success: true })
      const { guard } = await createGuard({
        turnstile: { siteKey: 'site', secretKey: 'secret' },
      })

      await expect(
        guard.assertRequestAllowed('1.1.1.1', undefined),
      ).rejects.toMatchObject({ code: 'LINK_CAPTCHA_FAILED' })
      expect(fetchMock).not.toHaveBeenCalled()
    })

    it('rejects a token Cloudflare does not accept', async () => {
      mockTurnstileResponse({ success: false, 'error-codes': ['invalid-input-response'] })
      const { guard } = await createGuard({
        turnstile: { siteKey: 'site', secretKey: 'secret' },
      })

      await expect(
        guard.assertRequestAllowed('1.1.1.1', 'bad-token'),
      ).rejects.toMatchObject({ code: 'LINK_CAPTCHA_FAILED' })
    })

    it('sends the secret, token and client IP to siteverify', async () => {
      const fetchMock = mockTurnstileResponse({ success: true })
      const { guard } = await createGuard({
        turnstile: { siteKey: 'site', secretKey: 'secret' },
      })

      await guard.assertRequestAllowed('1.1.1.1', 'good-token')

      expect(fetchMock).toHaveBeenCalledTimes(1)
      const [url, init] = fetchMock.mock.calls[0] as unknown as [
        string,
        RequestInit,
      ]
      expect(url).toBe(
        'https://challenges.cloudflare.com/turnstile/v0/siteverify',
      )
      expect(JSON.parse(init.body as string)).toEqual({
        secret: 'secret',
        response: 'good-token',
        remoteip: '1.1.1.1',
      })
    })

    it('treats a siteverify network failure as a failed check', async () => {
      vi.stubGlobal(
        'fetch',
        vi.fn(async () => {
          throw new TypeError('fetch failed')
        }),
      )
      const { guard } = await createGuard({
        turnstile: { siteKey: 'site', secretKey: 'secret' },
      })

      await expect(
        guard.assertRequestAllowed('1.1.1.1', 'good-token'),
      ).rejects.toMatchObject({ code: 'LINK_CAPTCHA_FAILED' })
    })

    it('allows five applications per IP per day and rejects the sixth', async () => {
      const { guard } = await createGuard()

      for (let i = 0; i < 5; i++) {
        await guard.assertRequestAllowed('2.2.2.2', undefined)
      }
      await expect(
        guard.assertRequestAllowed('2.2.2.2', undefined),
      ).rejects.toMatchObject({ code: 'LINK_APPLY_RATE_LIMITED' })
      await expect(
        guard.assertRequestAllowed('3.3.3.3', undefined),
      ).resolves.toBeUndefined()
    })

    it('expires the per-IP counter after a day', async () => {
      const helper = await redisHelper
      const { guard } = await createGuard()

      await guard.assertRequestAllowed('2.2.2.2', undefined)

      const keys = await helper.RedisService.getClient().keys('*link_apply_ip*')
      expect(keys).toHaveLength(1)
      const ttl = await helper.RedisService.getClient().ttl(keys[0])
      expect(ttl).toBeGreaterThan(86_000)
      expect(ttl).toBeLessThanOrEqual(86_400)
    })

    it('stops accepting applications once 20 are awaiting review', async () => {
      const full = await createGuard({ pending: 20 })
      await expect(
        full.guard.assertRequestAllowed('4.4.4.4', undefined),
      ).rejects.toMatchObject({ code: 'LINK_APPLY_QUEUE_FULL' })

      const open = await createGuard({ pending: 19 })
      await expect(
        open.guard.assertRequestAllowed('4.4.4.4', undefined),
      ).resolves.toBeUndefined()
    })

    it('does not spend the IP quota on a request rejected for a full queue', async () => {
      const full = await createGuard({ pending: 20 })
      for (let i = 0; i < 6; i++) {
        await full.guard
          .assertRequestAllowed('5.5.5.5', undefined)
          .catch(() => undefined)
      }

      const open = await createGuard({ pending: 0 })
      await expect(
        open.guard.assertRequestAllowed('5.5.5.5', undefined),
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

  describe('turnstile site key', () => {
    it.each([
      [undefined, null],
      [{ siteKey: 'site' }, null],
      [{ siteKey: 'site', secretKey: 'secret' }, 'site'],
    ])('exposes the site key only when both keys are set (%o)', async (turnstile, expected) => {
      const { guard } = await createGuard({ turnstile })
      await expect(guard.getTurnstileSiteKey()).resolves.toBe(expected)
    })
  })
})
