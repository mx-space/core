import { CacheTTL } from '@nestjs/cache-manager'
import {
  All,
  Delete,
  Get,
  NotFoundException,
  Param,
  Query,
  Request,
  Response,
} from '@nestjs/common'
import { Throttle } from '@nestjs/throttler'
import type { NodeResponse, NodeRequest } from '@nestjs/platform-node'

import { ApiController } from '~/common/decorators/api-controller.decorator'
import { Auth } from '~/common/decorators/auth.decorator'
import { HTTPDecorators } from '~/common/decorators/http.decorator'
import { HasAdminAccess } from '~/common/decorators/role.decorator'
import { AppErrorCode, createAppException } from '~/common/errors'
import { type EntityIdDto, EntityIdSchema } from '~/shared/dto/id.dto'
import sandboxTypeDeclaration from '~/utils/sandbox/sandbox-type-declaration.runtime.d.ts?raw'

import { createMockedContextResponse } from './mock-response.util'
import {
  type ServerlessLogQueryDto,
  ServerlessLogQuerySchema,
  type ServerlessReferenceDto,
  ServerlessReferenceSchema,
} from './serverless.schema'
import { ServerlessService } from './serverless.service'

@ApiController(['serverless', 'fn'])
export class ServerlessController {
  constructor(private readonly serverlessService: ServerlessService) {}

  @Get('/types')
  @Auth()
  @HTTPDecorators.RawResponse
  @CacheTTL(60 * 60 * 24)
  getCodeDefined() {
    return sandboxTypeDeclaration
  }

  @Get('/logs/:id')
  @Auth()
  async getInvocationLogs(
    @Param({ schema: EntityIdSchema }) param: EntityIdDto,
    @Query({ schema: ServerlessLogQuerySchema }) query: ServerlessLogQueryDto,
  ) {
    const { id } = param
    const { page, size, status } = query
    return this.serverlessService.getInvocationLogs(id, {
      page,
      size,
      status,
    })
  }

  @Get('/compiled/:id')
  @Auth()
  @HTTPDecorators.RawResponse
  async getCompiledCode(@Param({ schema: EntityIdSchema }) param: EntityIdDto) {
    const snippet = await this.serverlessService.repository.findById(param.id)
    if (!snippet) {
      throw new NotFoundException('Snippet not found')
    }
    return snippet.compiledCode ?? null
  }

  @Get('/log/:id')
  @Auth()
  async getInvocationLogDetail(@Param('id') id: string) {
    const log = await this.serverlessService.getInvocationLogDetail(id)
    if (!log) {
      throw new NotFoundException('Invocation log not found')
    }
    return log
  }

  @All('/:reference/:name/*path')
  @Throttle({
    default: {
      limit: 1000,
      ttl: 5000,
    },
  })
  @HTTPDecorators.RawResponse
  async runServerlessFunctionWildcard(
    @Param({ schema: ServerlessReferenceSchema }) param: ServerlessReferenceDto,
    @HasAdminAccess() hasAdminAccess: boolean,

    @Request() req: NodeRequest,
    @Response() reply: NodeResponse,
  ) {
    return this.runServerlessFunction(param, hasAdminAccess, req, reply)
  }

  @All('/:reference/:name')
  @Throttle({
    default: {
      limit: 100,
      ttl: 5000,
    },
  })
  @HTTPDecorators.RawResponse
  async runServerlessFunction(
    @Param({ schema: ServerlessReferenceSchema }) param: ServerlessReferenceDto,
    @HasAdminAccess() hasAdminAccess: boolean,

    @Request() req: NodeRequest,
    @Response() reply: NodeResponse,
  ) {
    const requestMethod = (req.method || '').toUpperCase()
    const { name, reference } = param
    const combinedPath = `${reference}/${name}`.replaceAll(/^\/+|\/+$/g, '')
    const snippet = await this.serverlessService.repository.findFunctionByPath(
      combinedPath,
      requestMethod,
    )

    const errorPath = `/${combinedPath}`
    if (!snippet) {
      throw createAppException(AppErrorCode.FUNCTION_NOT_FOUND, {
        path: errorPath,
      })
    }

    if (!snippet.enable) {
      throw createAppException(AppErrorCode.INVALID_PARAMETER, {
        message: `serverless function is not enabled, ${errorPath}`,
      })
    }

    if (snippet.private && !hasAdminAccess) {
      throw createAppException(AppErrorCode.SERVERLESS_NO_PERMISSION)
    }

    const result =
      await this.serverlessService.injectContextIntoServerlessFunctionAndCall(
        snippet,
        { req, res: createMockedContextResponse(reply), hasAdminAccess },
      )

    if (!reply.headersSent) {
      return reply.send(result)
    }
  }

  /**
   * Reset a built-in function. Stale built-in functions are deleted.
   */
  @Delete('/reset/:id')
  @Auth()
  async resetBuiltInFunction(@Param('id') id: string) {
    const builtIn = await this.serverlessService.isBuiltInFunction(id)
    if (!builtIn) {
      const snippet = await this.serverlessService.repository.findById(id)
      if (!snippet) {
        throw createAppException(AppErrorCode.FUNCTION_NOT_FOUND)
      }
      await this.serverlessService.repository.deleteById(id)
      return
    }
    await this.serverlessService.resetBuiltInFunction(builtIn)
  }
}
