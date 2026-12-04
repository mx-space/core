import type { NodeResponse, NodeRequest } from '@nestjs/platform-node'

import { logger } from '~/global/consola.global'
import { isDev } from '~/global/env.global'

export function applyRawCorsHeaders(
  reply: NodeResponse,
  request?: NodeRequest,
) {
  // Preserve the existing public streaming CORS contract.
  const origin = (request?.headers.origin as string | undefined) || ''
  if (origin) {
    reply.setHeader('Access-Control-Allow-Origin', origin)
    reply.setHeader('Vary', 'Origin')
    reply.setHeader('Access-Control-Allow-Credentials', 'true')
  }
}

export function initSse(reply: NodeResponse, request?: NodeRequest) {
  applyRawCorsHeaders(reply, request)
  reply.setHeader('Content-Type', 'text/event-stream')
  reply.setHeader('Cache-Control', 'no-cache, no-transform')
  reply.setHeader('Connection', 'keep-alive')
  reply.setHeader('X-Accel-Buffering', 'no')
  reply.flushHeaders()
}

export function sendSseEvent(
  reply: NodeResponse,
  event: string,
  data: unknown,
) {
  if (data === undefined) {
    if (isDev) {
      logger.debug(`[sse] event=${event} no-data`)
    }
    reply.write(`event: ${event}\n\n`)
    return
  }
  const payload = typeof data === 'string' ? data : JSON.stringify(data ?? null)
  if (isDev) {
    const size = typeof payload === 'string' ? payload.length : 0

    logger.debug(`[sse] event=${event} size=${size}`)
  }
  reply.write(`event: ${event}\n`)
  reply.write(`data: ${payload}\n\n`)
}

export function endSse(reply: NodeResponse) {
  reply.end()
}
