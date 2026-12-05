import { CacheKey, CacheTTL } from '@nestjs/cache-manager'
import type { CallHandler, ExecutionContext } from '@nestjs/common'
import { Reflector } from '@nestjs/core'
import { firstValueFrom, of } from 'rxjs'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { RequestContext } from '~/common/contexts/request.context'
import { HTTPDecorators } from '~/common/decorators/http.decorator'

vi.mock('~/global/env.global', async (importOriginal) => {
  const actual = await importOriginal<typeof import('~/global/env.global')>()
  return { ...actual, isTest: false }
})

const { REDIS } = await import('~/app.config')
const { HttpCacheInterceptor } =
  await import('~/common/interceptors/cache.interceptor')

interface FakeReply {
  statusCode: number
  headers: Record<string, string>
  set: (name: string, value: string) => void
  getHeader: (name: string) => string | undefined
}

const createReply = (): FakeReply => {
  const headers: Record<string, string> = {}
  return {
    statusCode: 200,
    headers,
    set(name, value) {
      headers[name] = value
    },
    getHeader(name) {
      return headers[name]
    },
  }
}

const createContext = (request: any, reply: FakeReply): ExecutionContext =>
  ({
    getType: () => 'http',
    getHandler: () => function handler() {},
    getClass: () => class {},
    switchToHttp: () => ({
      getRequest: () => request,
      getResponse: () => reply,
    }),
  }) as unknown as ExecutionContext

const createHandler = (value: unknown): CallHandler => ({
  handle: () => of(value),
})

const createInterceptor = (store: Map<string, unknown>) => {
  const cacheManager = {
    get: vi.fn(async (key: string) => store.get(key)),
    set: vi.fn(async (key: string, value: unknown) => {
      store.set(key, value)
    }),
  }
  const reflector = new Reflector()
  const httpAdapterHost = {
    httpAdapter: { getRequestMethod: () => 'GET' },
  }
  const interceptor = new HttpCacheInterceptor(
    cacheManager as any,
    reflector as any,
    httpAdapterHost as any,
  )
  return { interceptor, cacheManager }
}

const baseRequest = (overrides: Record<string, unknown> = {}) => ({
  method: 'GET',
  url: '/posts/paywalled-post',
  query: {},
  hasAdminAccess: false,
  hasReaderIdentity: false,
  isAuthenticated: false,
  ...overrides,
})

describe('HttpCacheInterceptor entitlement-keyed caching', () => {
  const originalDisableApiCache = REDIS.disableApiCache

  beforeEach(() => {
    REDIS.disableApiCache = false
  })

  afterEach(() => {
    REDIS.disableApiCache = originalDisableApiCache
  })

  it.each([undefined, { data: 'stale JSON' }])(
    'leaves raw responses with their controller and never reads or writes shared JSON cache (%j)',
    async (cached) => {
      class RawController {
        @HTTPDecorators.RawResponse
        serve() {}
      }
      const store = new Map<string, unknown>([
        ['mx-api-cache:/posts/paywalled-post', cached],
      ])
      const { interceptor, cacheManager } = createInterceptor(store)
      const reply = createReply()
      const context = createContext(baseRequest(), reply)
      vi.spyOn(context, 'getHandler').mockReturnValue(
        RawController.prototype.serve,
      )

      const result = await firstValueFrom(
        await interceptor.intercept(context, createHandler(reply)),
      )

      expect(result).toBe(reply)
      expect(cacheManager.get).not.toHaveBeenCalled()
      expect(cacheManager.set).not.toHaveBeenCalled()
      expect(reply.headers).toEqual({})
    },
  )

  it('marks a raw response to an identified request as private without touching shared cache', async () => {
    class RawController {
      @HTTPDecorators.RawResponse
      serve() {}
    }
    const store = new Map<string, unknown>()
    const { interceptor, cacheManager } = createInterceptor(store)
    const reply = createReply()
    const context = createContext(baseRequest({ hasAdminAccess: true }), reply)
    vi.spyOn(context, 'getHandler').mockReturnValue(
      RawController.prototype.serve,
    )

    await firstValueFrom(
      await interceptor.intercept(context, createHandler(reply)),
    )

    expect(cacheManager.get).not.toHaveBeenCalled()
    expect(cacheManager.set).not.toHaveBeenCalled()
    expect(reply.headers['cache-control']).toBe(
      'private, max-age=0, no-cache, no-store, must-revalidate',
    )
  })

  it('never writes an entitled member response to the shared cache and sends private cache-control', async () => {
    const store = new Map<string, unknown>()
    const { interceptor } = createInterceptor(store)
    const reply = createReply()
    const request = baseRequest({ hasReaderIdentity: true })
    const memberResponse = {
      data: { title: 'Full premium content' },
      meta: { paywall: { locked: false } },
    }

    const observable = await interceptor.intercept(
      createContext(request, reply),
      createHandler(memberResponse),
    )
    const result = await firstValueFrom(observable as any)

    expect(result).toEqual(memberResponse)
    expect(store.size).toBe(0)
    expect(reply.headers['cache-control']).toContain('private')
    expect(reply.headers['cdn-cache-control']).toContain('private')
  })

  it('does not replay a member-primed cache entry to an anonymous visitor', async () => {
    const store = new Map<string, unknown>()

    const { interceptor: memberInterceptor } = createInterceptor(store)
    await firstValueFrom(
      (await memberInterceptor.intercept(
        createContext(baseRequest({ hasReaderIdentity: true }), createReply()),
        createHandler({
          data: { title: 'Full premium content' },
          meta: { paywall: { locked: false } },
        }),
      )) as any,
    )

    expect(store.size).toBe(0)

    const { interceptor: anonInterceptor, cacheManager } =
      createInterceptor(store)
    const anonHandler = vi.fn(() =>
      of({ data: { title: 'teaser' }, meta: { paywall: { locked: true } } }),
    )
    const anonResult = await firstValueFrom(
      (await anonInterceptor.intercept(
        createContext(baseRequest(), createReply()),
        {
          handle: anonHandler,
        },
      )) as any,
    )

    expect(cacheManager.get).toHaveBeenCalled()
    expect(anonHandler).toHaveBeenCalled()
    expect(anonResult).toEqual({
      data: { title: 'teaser' },
      meta: { paywall: { locked: true } },
    })
  })

  it('caches an anonymous locked/teaser response and replays it on a subsequent anonymous request', async () => {
    const store = new Map<string, unknown>()
    const { interceptor: firstInterceptor } = createInterceptor(store)
    const teaserResponse = {
      data: { title: 'teaser' },
      meta: { paywall: { locked: true } },
    }

    await firstValueFrom(
      (await firstInterceptor.intercept(
        createContext(baseRequest(), createReply()),
        createHandler(teaserResponse),
      )) as any,
    )

    expect(store.size).toBe(1)

    const { interceptor: secondInterceptor, cacheManager } =
      createInterceptor(store)
    const secondResult = await firstValueFrom(
      (await secondInterceptor.intercept(
        createContext(baseRequest(), createReply()),
        createHandler({ data: { title: 'should-not-be-returned' } }),
      )) as any,
    )

    expect(cacheManager.get).toHaveBeenCalled()
    expect(secondResult).toEqual(teaserResponse)
  })

  it('skips the cache write for an entitled response even if identity detection regresses', async () => {
    const store = new Map<string, unknown>()
    const { interceptor } = createInterceptor(store)

    await firstValueFrom(
      (await interceptor.intercept(
        createContext(baseRequest(), createReply()),
        createHandler({
          data: { title: 'Full premium content' },
          meta: { paywall: { locked: false } },
        }),
      )) as any,
    )

    expect(store.size).toBe(0)
  })

  it('keeps an unguarded premium response out of shared caches when membership is unavailable', async () => {
    const store = new Map<string, unknown>()
    const { interceptor } = createInterceptor(store)
    const reply = createReply()
    const premiumResponse = {
      data: { is_premium: true, title: 'Full premium content' },
      meta: {},
    }

    const result = await firstValueFrom(
      (await interceptor.intercept(
        createContext(baseRequest(), reply),
        createHandler(premiumResponse),
      )) as any,
    )

    expect(result).toEqual(premiumResponse)
    expect(store.size).toBe(0)
    expect(reply.headers['cache-control']).toContain('private')
    expect(reply.headers['cdn-cache-control']).toContain('private')
  })

  it('does not replay an unguarded premium response left by an earlier configuration', async () => {
    const stalePremiumResponse = {
      data: { is_premium: true, title: 'Full premium content' },
      meta: {},
    }
    const store = new Map<string, unknown>([
      ['mx-api-cache:/posts/paywalled-post', stalePremiumResponse],
    ])
    const { interceptor } = createInterceptor(store)
    const teaserResponse = {
      data: { is_premium: true, title: 'Teaser' },
      meta: { paywall: { locked: true } },
    }
    const handler = vi.fn(() => of(teaserResponse))

    const result = await firstValueFrom(
      (await interceptor.intercept(
        createContext(baseRequest(), createReply()),
        { handle: handler },
      )) as any,
    )

    expect(handler).toHaveBeenCalled()
    expect(result).toEqual(teaserResponse)
    expect([...store.values()]).toContainEqual(teaserResponse)
  })

  it('sends private cache-control headers for any reader-identified request regardless of route', async () => {
    const store = new Map<string, unknown>()
    const { interceptor, cacheManager } = createInterceptor(store)
    const reply = createReply()

    await firstValueFrom(
      (await interceptor.intercept(
        createContext(baseRequest({ hasReaderIdentity: true }), reply),
        createHandler({ data: { ok: true } }),
      )) as any,
    )

    expect(cacheManager.get).not.toHaveBeenCalled()
    expect(cacheManager.set).not.toHaveBeenCalled()
    expect(reply.headers['cache-control']).toContain('private')
  })

  it('does not cache @RawResponse handlers that only declare @CacheTTL without an explicit @CacheKey', async () => {
    class RenderController {
      @HTTPDecorators.RawResponse
      @CacheTTL(3600)
      renderArticle() {}
    }

    const store = new Map<string, unknown>()
    const { interceptor, cacheManager } = createInterceptor(store)
    const reply = createReply()
    const context = createContext(
      baseRequest({ url: '/render/markdown/123' }),
      reply,
    )
    vi.spyOn(context, 'getHandler').mockReturnValue(
      RenderController.prototype.renderArticle,
    )
    vi.spyOn(context, 'getClass').mockReturnValue(RenderController)

    const result = await firstValueFrom(
      (await interceptor.intercept(
        context,
        createHandler('<html>article</html>'),
      )) as any,
    )

    expect(result).toBe('<html>article</html>')
    expect(cacheManager.get).not.toHaveBeenCalled()
    expect(cacheManager.set).not.toHaveBeenCalled()
  })

  it('caches string responses on @RawResponse handlers that explicitly declare @CacheKey (INV-10b)', async () => {
    class CachedRawController {
      @HTTPDecorators.RawResponse
      @CacheKey('rss-xml')
      @CacheTTL(3600)
      serve() {}
    }

    const store = new Map<string, unknown>()
    const { interceptor, cacheManager } = createInterceptor(store)
    const reply = createReply()
    const context = createContext(baseRequest({ url: '/feed' }), reply)
    vi.spyOn(context, 'getHandler').mockReturnValue(
      CachedRawController.prototype.serve,
    )

    const first = await firstValueFrom(
      (await interceptor.intercept(
        context,
        createHandler('<rss>fresh</rss>'),
      )) as any,
    )
    expect(first).toBe('<rss>fresh</rss>')
    expect(cacheManager.set).toHaveBeenCalledWith(
      'rss-xml',
      '<rss>fresh</rss>',
      3_600_000,
    )

    const secondHandler = vi.fn(() => of('<rss>should-not-run</rss>'))
    const second = await firstValueFrom(
      (await interceptor.intercept(context, { handle: secondHandler })) as any,
    )
    expect(second).toBe('<rss>fresh</rss>')
    expect(secondHandler).not.toHaveBeenCalled()
  })

  it('partitions cache keys by RequestContext language even without withQuery (INV-10a)', async () => {
    const store = new Map<string, unknown>()
    const { interceptor } = createInterceptor(store)

    const runWithLang = async (lang: string, payload: unknown) => {
      const req = baseRequest({ url: '/posts/123' })
      const ctx = new RequestContext(req as any, createReply() as any)
      ctx.lang = lang
      return RequestContext.run(ctx, async () =>
        firstValueFrom(
          (await interceptor.intercept(
            createContext(req, createReply()),
            createHandler(payload),
          )) as any,
        ),
      )
    }

    const ja = await runWithLang('ja', { data: { title: '日本語' } })
    const en = await runWithLang('en', { data: { title: 'English' } })

    expect(ja).toEqual({ data: { title: '日本語' } })
    expect(en).toEqual({ data: { title: 'English' } })
    expect(store.has('mx-api-cache:/posts/123#ja')).toBe(true)
    expect(store.has('mx-api-cache:/posts/123#en')).toBe(true)
  })
})
