import type { IncomingMessage } from 'node:http'

import type { ExecutionContext } from '@nestjs/common'
import type { NodeRequest } from '@nestjs/platform-node'

import type { SessionUser } from '~/modules/auth/auth.types'

type BizRequest = {
  user?: SessionUser
  isGuest: boolean

  authProvider?: string
  hasAdminAccess?: boolean
  hasReaderIdentity?: boolean
  isAuthenticated: boolean
  token?: string
  readerId?: string
  rawBody?: Buffer
  commentUploadMaxFileSize?: number
}

export type HttpBizRequest = NodeRequest &
  BizRequest & { method: string; url: string }

export type BizIncomingMessage = IncomingMessage & BizRequest

export function isHttpExecutionContext(
  context: Pick<ExecutionContext, 'getType'>,
): boolean {
  return context.getType() === 'http'
}

export function getNestExecutionContextRequest(
  context: ExecutionContext,
): HttpBizRequest {
  return context.switchToHttp().getRequest<NodeRequest>() as any
}
