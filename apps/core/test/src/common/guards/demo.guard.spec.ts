import type { ExecutionContext } from '@nestjs/common'
import { Reflector } from '@nestjs/core'
import { describe, expect, it, vi } from 'vitest'

import { ALLOW_IN_DEMO_METADATA } from '~/common/decorators/allow-in-demo.decorator'
import { AppErrorCode } from '~/common/errors'
import { AppException } from '~/common/errors/exception.types'
import { DemoGuard } from '~/common/guards/demo.guard'

const createContext = (
  method: string,
  options: { type?: 'http' | 'ws'; handler?: object; cls?: object } = {},
) => {
  const handler = options.handler ?? function handler() {}
  const cls = options.cls ?? class DummyController {}
  const request = { method, headers: {} }
  const context = {
    getType: () => options.type ?? 'http',
    getHandler: () => handler,
    getClass: () => cls,
    switchToHttp: () => ({ getRequest: () => request }),
  } as unknown as ExecutionContext
  return { context, handler, cls }
}

describe('DemoGuard (INV-17)', () => {
  const createGuard = (demoEnabled: boolean) => {
    const reflector = new Reflector()
    const guard = new DemoGuard(reflector)
    vi.spyOn(guard as any, 'isDemoMode').mockReturnValue(demoEnabled)
    return { guard, reflector }
  }

  it('allows all HTTP methods when DEMO_MODE is disabled', () => {
    const { guard } = createGuard(false)
    for (const method of ['GET', 'POST', 'PUT', 'PATCH', 'DELETE']) {
      expect(guard.canActivate(createContext(method).context)).toBe(true)
    }
  })

  it('allows safe read-only HTTP methods and WS contexts when DEMO_MODE is enabled', () => {
    const { guard } = createGuard(true)
    for (const method of ['GET', 'HEAD', 'OPTIONS', 'get']) {
      expect(guard.canActivate(createContext(method).context)).toBe(true)
    }
    expect(
      guard.canActivate(createContext('POST', { type: 'ws' }).context),
    ).toBe(true)
  })

  it('blocks mutating HTTP methods with DEMO_FORBIDDEN when DEMO_MODE is enabled', () => {
    const { guard } = createGuard(true)
    for (const method of ['POST', 'PUT', 'PATCH', 'DELETE']) {
      let caught: unknown
      try {
        guard.canActivate(createContext(method).context)
      } catch (err) {
        caught = err
      }
      expect(caught).toBeInstanceOf(AppException)
      expect((caught as AppException).code).toBe(AppErrorCode.DEMO_FORBIDDEN)
      expect((caught as AppException).getStatus()).toBe(403)
    }
  })

  it('permits mutating routes explicitly annotated with @AllowInDemo()', () => {
    const { guard } = createGuard(true)
    const handler = function preview() {}
    Reflect.defineMetadata(ALLOW_IN_DEMO_METADATA, true, handler)

    expect(guard.canActivate(createContext('POST', { handler }).context)).toBe(
      true,
    )

    class AllowedController {}
    Reflect.defineMetadata(ALLOW_IN_DEMO_METADATA, true, AllowedController)
    expect(
      guard.canActivate(
        createContext('DELETE', { cls: AllowedController }).context,
      ),
    ).toBe(true)
  })
})
