import type { CanActivate, ExecutionContext } from '@nestjs/common'
import { Injectable } from '@nestjs/common'
import { Reflector } from '@nestjs/core'

import { DEMO_MODE } from '~/app.config'
import { ALLOW_IN_DEMO_METADATA } from '~/common/decorators/allow-in-demo.decorator'
import { AppErrorCode, createAppException } from '~/common/errors'
import {
  getNestExecutionContextRequest,
  isHttpExecutionContext,
} from '~/transformers/get-req.transformer'

const SAFE_DEMO_METHODS = new Set(['GET', 'HEAD', 'OPTIONS'])

/**
 * Enforces `DEMO_MODE` globally across all HTTP controllers (INV-17):
 * blocks mutating HTTP methods unless the handler or controller is explicitly
 * opted in via `@AllowInDemo()`.
 */
@Injectable()
export class DemoGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  protected isDemoMode(): boolean {
    return DEMO_MODE
  }

  canActivate(context: ExecutionContext): boolean {
    if (!this.isDemoMode() || !isHttpExecutionContext(context)) {
      return true
    }

    const request = getNestExecutionContextRequest(context)
    const method = (request.method ?? 'GET').toUpperCase()
    if (SAFE_DEMO_METHODS.has(method)) {
      return true
    }

    const allowed = this.reflector.getAllAndOverride<boolean>(
      ALLOW_IN_DEMO_METADATA,
      [context.getHandler(), context.getClass()],
    )
    if (allowed) {
      return true
    }

    throw createAppException(AppErrorCode.DEMO_FORBIDDEN)
  }
}
