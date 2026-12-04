import { HttpException, HttpStatus } from '@nestjs/common'
import type { NodeRequest, NodeResponse } from '@nestjs/platform-node'

import type { HttpBodyError } from '~/common/decorators/http-route-options.decorator'

import { createCompanionFailureResponse } from './companion-response'

export const companionPresenceHttpErrorHandler = (
  error: HttpBodyError,
  _request: NodeRequest,
  reply: NodeResponse,
) => {
  const status =
    error instanceof HttpException ? error.getStatus() : error.statusCode
  const failure =
    status === HttpStatus.BAD_REQUEST
      ? {
          code: 'COMPANION_PAYLOAD_INVALID',
          message: 'Companion request body is not valid JSON.',
        }
      : status === HttpStatus.UNSUPPORTED_MEDIA_TYPE
        ? {
            code: 'COMPANION_MEDIA_TYPE_UNSUPPORTED',
            message: 'Companion requests require application/json.',
          }
        : status === HttpStatus.PAYLOAD_TOO_LARGE
          ? {
              code: 'COMPANION_PAYLOAD_TOO_LARGE',
              message: 'Companion payload exceeds the negotiated limit.',
            }
          : undefined
  if (!failure) throw error
  return reply
    .status(status!)
    .type('application/json')
    .send(createCompanionFailureResponse(failure))
}
