import { HttpException } from '@nestjs/common'
import type { NodeResponse } from '@nestjs/platform-node'

import type { FunctionContextResponse } from './function.types'

export const createMockedContextResponse = (
  reply: NodeResponse,
): FunctionContextResponse => {
  const response: FunctionContextResponse = {
    throws(code, message) {
      throw new HttpException(message, code)
    },
    type(type: string) {
      reply.type(type)
      return response
    },
    send(data: any) {
      return reply.send(data)
    },
    status(code: number, message?: string) {
      reply.statusCode = code
      if (message) {
        reply.statusMessage = message
      }
      return response
    },
  }
  return response
}
