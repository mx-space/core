import {
  BadRequestException,
  Logger,
  PayloadTooLargeException,
  UnsupportedMediaTypeException,
} from '@nestjs/common'
import type { NestApplicationOptions } from '@nestjs/common'
import {
  NodeAdapter,
  type NodeRequest,
  type NodeResponse,
  type NodeRouter,
} from '@nestjs/platform-node'

import {
  HTTP_ROUTE_OPTIONS,
  type HttpBodyError,
  type HttpRouteOptions,
} from '~/common/decorators/http-route-options.decorator'
import { getIp } from '~/utils/ip.util'

const logger = new Logger('HTTP')
const DEFAULT_BODY_LIMIT = 1024 * 1024

export function resolveTrustProxy() {
  const raw = process.env.TRUST_PROXY?.trim()
  if (!raw) return (_address: string, hop: number) => hop < 1
  const lower = raw.toLowerCase()
  if (lower === 'true') return true
  if (lower === 'false') return false
  if (/^\d+$/.test(raw)) {
    const hops = Number.parseInt(raw, 10)
    return (_address: string, hop: number) => hop < hops
  }
  return raw.split(',').map((s) => s.trim())
}

// Fastify CORS always varied on Origin; the native cors middleware skips Vary
// when Origin is absent or rejected, letting shared caches cross-serve CORS.
function varyOnOrigin(response: NodeResponse) {
  const current = response.getHeader('vary')
  const value = Array.isArray(current) ? current.join(', ') : current
  const tokens = String(value ?? '')
    .split(',')
    .map((token) => token.trim().toLowerCase())
  if (tokens.includes('origin') || tokens.includes('*')) return
  response.setHeader('Vary', value ? `${value}, Origin` : 'Origin')
}

function requestBoundary(
  request: NodeRequest,
  response: NodeResponse,
  next: () => void,
) {
  varyOnOrigin(response)
  request.headers.origin ||= request.headers.host
  const url = request.url || ''
  const logWarn = (message: string) =>
    logger.warn(
      `${message}\nPath: ${url}\nIP: ${getIp(request)}\nUA: ${request.headers['user-agent']}`,
    )
  if (url.endsWith('.php')) {
    response.statusMessage =
      'Eh. PHP is not support on this machine. Yep, I also think PHP is bestest programming language. But for me it is beyond my reach.'
    logWarn('PHP is the best language in the world!!!!!')
    response.status(418).send()
    return
  }
  if (/\/(?:adminer|admin|wp-login|phpmyadmin|\.env)$/i.test(url)) {
    response.statusMessage = 'Hey, What the fuck are you doing!'
    response.statusCode = request.headers['user-agent']?.includes('mx-space')
      ? 666
      : 200
    logWarn(
      'Heads up — someone is probing for vulnerabilities. Let me see which little troublemaker this is.\n',
    )
    response.send('Check request header to find an egg.')
    return
  }
  if (url.endsWith('favicon.ico') || url.endsWith('manifest.json')) {
    response.status(204).send()
    return
  }
  next()
}

// A parser-only NodeRouter uses the public adapter API. It never opens a server
// or registers routes; handle(..., next) preserves the selected route's params.
function createBodyParser(options: HttpRouteOptions) {
  const adapter = new NodeAdapter()
  const limit = options.bodyLimit ?? DEFAULT_BODY_LIMIT
  adapter.useBodyParser('json', true, { limit, strict: false, inflate: false })
  adapter.useBodyParser('text', !!options.rawBody, { limit, inflate: false })
  adapter.useBodyParser('raw', !!options.rawBody, {
    limit,
    inflate: false,
    type: options.rawBody
      ? ['application/octet-stream', 'multipart/form-data']
      : 'application/octet-stream',
  })
  return adapter.getInstance<NodeRouter>()
}

class HttpNodeAdapter extends NodeAdapter {
  constructor() {
    super({ trustProxy: resolveTrustProxy() })
    const router = this.getInstance<NodeRouter>()
    const register = router.route.bind(router)
    const parsers = new Map<HttpRouteOptions | undefined, NodeRouter>()

    // Nest copies controller method metadata onto the registered handler. Wrap
    // the actual matched route: policy selection then shares all of the native
    // router's method, decoding, specificity and trailing-slash semantics.
    router.route = (method, path, handler) => {
      const options = Reflect.getMetadata(HTTP_ROUTE_OPTIONS, handler) as
        HttpRouteOptions | undefined
      let parser = parsers.get(options)
      if (!parser) {
        parser = createBodyParser(options ?? {})
        parsers.set(options, parser)
      }
      const bodyParser = parser
      return register(method, path, (request, response, next) => {
        if (request.method === 'GET' || request.method === 'HEAD')
          return handler(request, response, next)
        const mediaType = request.headers['content-type']
          ?.split(';', 1)[0]
          .trim()
          .toLowerCase()
        const fail = (error: HttpBodyError) => {
          if (
            options?.rawBody &&
            (error.statusCode === 413 ||
              error instanceof PayloadTooLargeException)
          ) {
            return response.status(413).json({
              error: {
                code: 'PAYLOAD_TOO_LARGE',
                message: 'Request body exceeds the allowed size',
              },
            })
          }
          if (!options?.errorHandler) return next(error)
          try {
            return options.errorHandler(error, request, response)
          } catch (error) {
            next(error)
          }
        }
        const hasBody =
          Number(request.headers['content-length']) > 0 ||
          request.headers['transfer-encoding'] !== undefined
        if (options?.mediaTypes) {
          if (!mediaType || !options.mediaTypes.includes(mediaType)) {
            return fail(
              new UnsupportedMediaTypeException('Unsupported Media Type'),
            )
          }
        } else if (
          (!mediaType && hasBody) ||
          (mediaType &&
            ![
              'application/json',
              'text/plain',
              'application/octet-stream',
              'multipart/form-data',
            ].includes(mediaType))
        ) {
          return fail(
            new UnsupportedMediaTypeException('Unsupported Media Type'),
          )
        }
        const limit = options?.bodyLimit ?? DEFAULT_BODY_LIMIT
        const boundsBody =
          mediaType !== 'multipart/form-data' || options?.rawBody
        if (boundsBody && Number(request.headers['content-length']) > limit) {
          request.resume()
          return fail(
            new PayloadTooLargeException(
              'Request body exceeds the allowed size',
            ),
          )
        }
        let rejected = false
        let received = 0
        const cleanup = () => {
          request.off('data', countBytes)
          request.off('end', cleanup)
          request.off('close', cleanup)
        }
        const countBytes = (chunk: Buffer | string) => {
          received += Buffer.isBuffer(chunk)
            ? chunk.byteLength
            : Buffer.byteLength(chunk)
          if (received <= limit) return
          rejected = true
          cleanup()
          fail(
            new PayloadTooLargeException(
              'Request body exceeds the allowed size',
            ),
          )
        }
        // Native parsers drain an oversized body before reporting its error.
        // Bound admission separately so a slow client receives 413 before EOF.
        // Multipart uploads own their own limits unless this is a signed body.
        if (boundsBody) {
          request.on('data', countBytes)
          request.once('end', cleanup)
          request.once('close', cleanup)
        }
        // Fastify did not install a decompressor. Read the literal wire bytes,
        // retaining Content-Encoding for handlers and signature verification.
        const encoding = request.headers['content-encoding']
        delete request.headers['content-encoding']
        return bodyParser.handle(request, response, (error?: HttpBodyError) => {
          cleanup()
          if (encoding !== undefined)
            request.headers['content-encoding'] = encoding
          if (rejected) return
          if (error) return fail(error)
          if (mediaType === 'application/json' && !request.rawBody?.length) {
            return fail(
              new BadRequestException(
                "Body cannot be empty when content-type is set to 'application/json'",
              ),
            )
          }
          if (!options?.rawBody) delete request.rawBody
          return handler(request, response, next)
        })
      })
    }
  }

  override initHttpServer(options: NestApplicationOptions) {
    super.initHttpServer(options)
    const server = this.getHttpServer()
    server.keepAliveTimeout = 72_000
    server.requestTimeout = 0
  }

  override registerParserMiddleware() {
    // Called after enableCors and before Nest middleware. Parsing itself is
    // route-local, so terminating middleware (Better Auth) owns its raw stream.
    this.use(requestBoundary)
  }
}

export function createHttpAdapter(): NodeAdapter {
  return new HttpNodeAdapter()
}
