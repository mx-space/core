import type { ModuleMetadata } from '@nestjs/common'
import type { NestNodeApplication } from '@nestjs/platform-node'
import { Test, TestingModule } from '@nestjs/testing'
import { AuthTestingGuard } from 'test/mock/guard/auth.guard'

import { createHttpAdapter } from '~/common/adapters/node.adapter'
import { AuthGuard } from '~/common/guards/auth.guard'
import { requestCaseNormalizationPipeInstance } from '~/common/pipes/case-normalization.pipe'
import { standardSchemaValidationPipeInstance } from '~/common/zod'

export const setupE2EApp = async (module: TestingModule | ModuleMetadata) => {
  let nextModule: TestingModule
  if (module instanceof TestingModule) {
    nextModule = module
  } else {
    nextModule = await Test.createTestingModule(module)
      .overrideGuard(AuthGuard)
      .useClass(AuthTestingGuard)
      .compile()
  }

  const app =
    nextModule.createNestApplication<NestNodeApplication>(createHttpAdapter())
  app.use((request, _response, next) => {
    // Mirror the global role annotation on public routes as well as @Auth routes.
    request.hasAdminAccess = Boolean(request.headers['test-token'])
    request.isAuthenticated = request.hasAdminAccess
    next()
  })
  app.useGlobalPipes(
    requestCaseNormalizationPipeInstance,
    standardSchemaValidationPipeInstance,
  )

  await app.init()

  return app
}
