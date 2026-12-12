import type { ExecutionContext } from '@nestjs/common'
import { Reflector } from '@nestjs/core'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { Captcha } from '~/modules/captcha/captcha.decorator'
import { CaptchaGuard } from '~/modules/captcha/captcha.guard'

class Routes {
  @Captcha('friendLink')
  guarded() {}

  open() {}
}

function contextFor(
  handler: keyof Routes,
  request: {
    headers: Record<string, string>
    hasAdminAccess?: boolean
    ip?: string
  },
) {
  return {
    getType: () => 'http',
    getHandler: () => Routes.prototype[handler],
    getClass: () => Routes,
    switchToHttp: () => ({
      getRequest: () => request,
      getResponse: () => ({}),
    }),
  } as unknown as ExecutionContext
}

const enabled = {
  enable: true,
  provider: 'turnstile',
  siteKey: 'site',
  secretKey: 'secret',
  scenes: { friendLink: true, guestComment: false },
}

function createGuard(captchaOptions: unknown, siteverify = { success: true }) {
  const configsService = { get: vi.fn(async () => captchaOptions) }
  const fetchMock = vi.fn(
    async () =>
      new Response(JSON.stringify(siteverify), {
        headers: { 'content-type': 'application/json' },
      }),
  )
  vi.stubGlobal('fetch', fetchMock)
  return {
    guard: new CaptchaGuard(new Reflector(), configsService as any),
    configsService,
    fetchMock,
  }
}

describe('CaptchaGuard', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('lets a route without a scene through without reading config', async () => {
    const { guard, configsService } = createGuard(enabled)

    await expect(
      guard.canActivate(contextFor('open', { headers: {} })),
    ).resolves.toBe(true)
    expect(configsService.get).not.toHaveBeenCalled()
  })

  it('lets requests through while the scene is off', async () => {
    const { guard } = createGuard({
      ...enabled,
      scenes: { friendLink: false, guestComment: true },
    })

    await expect(
      guard.canActivate(contextFor('guarded', { headers: {} })),
    ).resolves.toBe(true)
  })

  it('lets requests through while the keys are missing', async () => {
    const { guard } = createGuard({ ...enabled, secretKey: '' })

    await expect(
      guard.canActivate(contextFor('guarded', { headers: {} })),
    ).resolves.toBe(true)
  })

  it('never challenges the owner', async () => {
    const { guard, fetchMock } = createGuard(enabled)

    await expect(
      guard.canActivate(
        contextFor('guarded', { headers: {}, hasAdminAccess: true }),
      ),
    ).resolves.toBe(true)
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('rejects a missing token with CAPTCHA_REQUIRED and the public config to recover', async () => {
    const { guard } = createGuard(enabled)

    await expect(
      guard.canActivate(contextFor('guarded', { headers: {} })),
    ).rejects.toMatchObject({
      code: 'CAPTCHA_REQUIRED',
      details: { provider: 'turnstile', siteKey: 'site' },
    })
  })

  it('rejects a token Cloudflare refuses with CAPTCHA_FAILED', async () => {
    const { guard } = createGuard(enabled, { success: false })

    await expect(
      guard.canActivate(
        contextFor('guarded', { headers: { 'x-captcha-token': 'bad' } }),
      ),
    ).rejects.toMatchObject({ code: 'CAPTCHA_FAILED' })
  })

  it('verifies the header token with the secret and client IP', async () => {
    const { guard, fetchMock } = createGuard(enabled)

    await expect(
      guard.canActivate(
        contextFor('guarded', {
          headers: { 'x-captcha-token': 'good' },
          ip: '203.0.113.7',
        }),
      ),
    ).resolves.toBe(true)
    const [, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit]
    expect(JSON.parse(init.body as string)).toEqual({
      secret: 'secret',
      response: 'good',
      remoteip: '203.0.113.7',
    })
  })
})
