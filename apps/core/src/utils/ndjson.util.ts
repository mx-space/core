import type { NodeResponse, NodeRequest } from '@nestjs/platform-node'
import type { Observable } from 'rxjs'

import { applyRawCorsHeaders } from './sse.util'

export function applyNdjsonHeaders(reply: NodeResponse, request?: NodeRequest) {
  applyRawCorsHeaders(reply, request)
  reply.setHeader('Content-Type', 'application/x-ndjson; charset=utf-8')
  reply.setHeader('Cache-Control', 'no-cache, no-transform')
  reply.setHeader('X-Accel-Buffering', 'no')
  reply.flushHeaders()
}

export function writeNdjsonLine(reply: NodeResponse, line: unknown) {
  reply.write(`${JSON.stringify(line)}\n`)
}

export function subscribeNdjson(
  reply: NodeResponse,
  stream$: Observable<unknown>,
): Promise<void> {
  return new Promise((resolve, reject) => {
    const subscription = stream$.subscribe({
      next: (line) => writeNdjsonLine(reply, line),
      error: (error) => {
        if (!reply.writableEnded) reply.end()
        reject(error)
      },
      complete: () => {
        if (!reply.writableEnded) reply.end()
        resolve()
      },
    })
    reply.once('close', () => {
      subscription.unsubscribe()
      if (!reply.writableEnded) reply.end()
      resolve()
    })
  })
}
