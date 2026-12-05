import type {
  CallHandler,
  ExecutionContext,
  NestInterceptor,
} from '@nestjs/common'
import { Injectable, Logger, RequestMethod } from '@nestjs/common'
import { HttpAdapterHost, Reflector } from '@nestjs/core'
import type { NodeResponse } from '@nestjs/platform-node'
import { Observable, of, tap } from 'rxjs'

import { HTTP_CACHE, REDIS } from '~/app.config'
import { RequestContext } from '~/common/contexts/request.context'
import { API_CACHE_PREFIX } from '~/constants/cache.constant'
import * as META from '~/constants/meta.constant'
import { RESPONSE_PASSTHROUGH_METADATA } from '~/constants/system.constant'
import { isTest } from '~/global/env.global'
import { CacheService } from '~/processors/redis/cache.service'
import {
  getNestExecutionContextRequest,
  isHttpExecutionContext,
} from '~/transformers/get-req.transformer'
import { hashString } from '~/utils/tool.util'

@Injectable()
export class HttpCacheInterceptor implements NestInterceptor {
  private readonly logger = new Logger(HttpCacheInterceptor.name)

  constructor(
    private readonly cacheManager: CacheService,
    private readonly reflector: Reflector,
    private readonly httpAdapterHost: HttpAdapterHost,
  ) {}

  async intercept(
    context: ExecutionContext,
    next: CallHandler<any>,
  ): Promise<Observable<any>> {
    if (!isHttpExecutionContext(context) || REDIS.disableApiCache || isTest) {
      return next.handle()
    }

    const request = this.getRequest(context)
    const res = context.switchToHttp().getResponse<NodeResponse>()

    const cacheOptions = this.reflector.get(
      META.HTTP_CACHE_META_OPTIONS,
      context.getHandler(),
    )

    const hasIdentity =
      request.hasAdminAccess ||
      request.hasReaderIdentity ||
      request.isAuthenticated

    if (hasIdentity && !cacheOptions?.force) {
      this.setPrivateCacheHeader(res)
      return next.handle()
    }

    const handler = context.getHandler()

    // Raw handlers own the socket, headers and response lifetime. Only opt in
    // when the handler explicitly declares a managed @CacheKey (such as RSS or
    // Sitemap, which have matching cache-invalidation hooks), and restrict
    // caching strictly to string/Buffer payloads so visibility-sensitive raw
    // routes (e.g. /render/markdown/:id) never serve stale private HTML.
    const isRawResponse = Boolean(
      this.reflector.getAllAndOverride<boolean>(RESPONSE_PASSTHROUGH_METADATA, [
        handler,
        context.getClass(),
      ]),
    )
    const metaCacheKey = this.reflector.get(
      META.HTTP_CACHE_KEY_METADATA,
      handler,
    )
    const metaTTL = this.reflector.get(META.HTTP_CACHE_TTL_METADATA, handler)
    if (isRawResponse && !metaCacheKey) {
      return next.handle()
    }

    if (request.method.toLowerCase() !== 'get') {
      return next.handle()
    }

    const query: any = request.query || {}
    if (query.ts || query.timestamp || query._t || query.t) {
      return next.handle()
    }

    if (this.reflector.get(META.HTTP_CACHE_DISABLE, handler)) {
      return next.handle()
    }

    const key = this.trackBy(context)
    const ttl = metaTTL || HTTP_CACHE.ttl

    try {
      let timeoutId: ReturnType<typeof setTimeout> | undefined
      const value = await Promise.race([
        this.cacheManager.get(key),
        new Promise<undefined>((resolve) => {
          timeoutId = setTimeout(() => resolve(undefined), 3000)
        }),
      ]).finally(() => {
        if (timeoutId !== undefined) clearTimeout(timeoutId)
      })

      const isCacheableRaw = (v: unknown): boolean =>
        typeof v === 'string' || Buffer.isBuffer(v)

      const hasSafeCachedValue =
        !!value &&
        (isRawResponse
          ? isCacheableRaw(value)
          : !this.isUnsafeForSharedCache(value))

      if (hasSafeCachedValue) {
        this.logger.debug(`hit cache:${key}`)
        this.setCacheHeader(res, ttl)
      }

      return hasSafeCachedValue
        ? of(value)
        : next.handle().pipe(
            tap((response) => {
              if (isRawResponse) {
                if (!res.headersSent && isCacheableRaw(response)) {
                  this.cacheManager.set(key, response, ttl * 1000)
                  this.setCacheHeader(res, ttl)
                }
                return
              }
              if (response && this.isUnsafeForSharedCache(response)) {
                this.setPrivateCacheHeader(res)
                return
              }
              if (response) {
                this.cacheManager.set(key, response, ttl * 1000)
              }
              this.setCacheHeader(res, ttl)
            }),
          )
    } catch (error) {
      this.logger.warn(`Cache get failed for key=${key}: ${error}`)
      return next.handle()
    }
  }

  private isUnsafeForSharedCache(response: any): boolean {
    if (response?.meta?.paywall?.locked === false) return true

    const data = response?.data
    return (
      (data?.is_premium === true || data?.isPremium === true) &&
      response?.meta?.paywall?.locked !== true
    )
  }

  private setPrivateCacheHeader(res: NodeResponse) {
    if (res.statusCode !== 200) return
    const cacheValue = 'private, max-age=0, no-cache, no-store, must-revalidate'
    res.set('cdn-cache-control', cacheValue)
    res.set('cache-control', cacheValue)
    res.set('cloudflare-cdn-cache-control', cacheValue)
  }

  private setCacheHeader(res: NodeResponse, ttl: number) {
    if (res.statusCode !== 200) return
    res.set('x-mx-cache', 'hit')

    if (HTTP_CACHE.enableCDNHeader) {
      const cdnValue = `max-age=${ttl}, stale-while-revalidate=60`
      res.set('cdn-cache-control', cdnValue)
      res.set('Cloudflare-CDN-Cache-Control', cdnValue)
    }

    if (res.getHeader('cache-control')) {
      return
    }

    const parts: string[] = []
    if (HTTP_CACHE.enableForceCacheHeader) {
      parts.push(`max-age=${ttl}`)
    }
    if (HTTP_CACHE.enableCDNHeader) {
      parts.push(`s-maxage=${ttl}, stale-while-revalidate=60`)
    }

    if (parts.length > 0) {
      res.set('cache-control', parts.join(', '))
    }
  }

  private trackBy(context: ExecutionContext): string {
    const request = this.getRequest(context)
    const httpServer = this.httpAdapterHost.httpAdapter
    const isGetRequest =
      request &&
      httpServer.getRequestMethod(request) === RequestMethod[RequestMethod.GET]
    const cacheKey = this.reflector.get(
      META.HTTP_CACHE_KEY_METADATA,
      context.getHandler(),
    )
    const originalKey =
      isGetRequest && cacheKey ? cacheKey : this.fallbackKey(context)
    return this.transformCacheKey(originalKey, context)
  }

  private transformCacheKey(key: string, context: ExecutionContext): string {
    const cacheOptions = this.reflector.get(
      META.HTTP_CACHE_META_OPTIONS,
      context.getHandler(),
    )
    const lang = RequestContext.currentLang()
    let base = key
    if (cacheOptions?.withQuery) {
      const queryString = this.getRequest(context).url.split('?')[1]
      if (queryString) {
        base = `${key}?${hashString(queryString)}`
      }
    }
    return lang ? `${base}#${lang}` : base
  }

  private fallbackKey(context: ExecutionContext): string {
    return `${API_CACHE_PREFIX}${this.getRequest(context).url}`
  }

  get getRequest() {
    return getNestExecutionContextRequest.bind(
      this,
    ) as typeof getNestExecutionContextRequest
  }
}
