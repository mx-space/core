import type { ExecutionContext } from '@nestjs/common'
import { Reflector } from '@nestjs/core'
import { describe, expect, it, vi } from 'vitest'

import { Captcha } from '~/modules/captcha/captcha.decorator'
import { CaptchaGuard } from '~/modules/captcha/captcha.guard'

class Routes {
  @Captcha('friendLink')
  guarded() {}

  open() {}
}

function contextFor(
  handler: keyof Routes,
  request: { headers: Record<string, string>; hasAdminAccess?: boolean; ip?: string },
) {
  return {
    getType: () => 'http',
    getHandler: () => Routes.prototype[handler],
    getClass: () => Routes,
    switchToHttp: () => ({ getRequest: () => request, getResponse: () => ({}) }),
  } as unknown as ExecutionContext
}

function createGuard(options: { active: boolean; verified?: boolean }) {
  const captchaService = {
    verify: vi.fn(async () => options.verified ?? true),
    getPublicConfig: vi.fn(async () =>
      options.active
        ? { provider: 'turnstile', siteKey: 'site', scenes: ['friendLink'] }
        : null,
    ),
  }
  return {
    guard: new CaptchaGuard(new Reflector(), captchaService as any),
    captchaService,
  }
}

describe('CaptchaGuard', () => {
  it('lets a route without a scene through untouched', async () => {
    const { guard, captchaService } = createGuard({ active: true })

    await expect(
      guard.canActivate(contextFor('open', { headers: {} })),
    ).resolves.toBe(true)
    expect(captchaService.getPublicConfig).not.toHaveBeenCalled()
  })

  it('lets requests through while only other scenes are active', async () => {
    const { guard, captchaService } = createGuard({ active: true })
    captchaService.getPublicConfig.mockResolvedValue({
      provider: 'turnstile',
      siteKey: 'site',
      scenes: ['guestComment'],
    })

    await expect(
      guard.canActivate(contextFor('guarded', { headers: {} })),
    ).resolves.toBe(true)
  })

  it('lets requests through while the scene is inactive', async () => {
    const { guard } = createGuard({ active: false })

    await expect(
      guard.canActivate(contextFor('guarded', { headers: {} })),
    ).resolves.toBe(true)
  })

  it('never challenges the owner', async () => {
    const { guard, captchaService } = createGuard({ active: true })

    await expect(
      guard.canActivate(
        contextFor('guarded', { headers: {}, hasAdminAccess: true }),
      ),
    ).resolves.toBe(true)
    expect(captchaService.verify).not.toHaveBeenCalled()
  })

  it('rejects a missing token with CAPTCHA_REQUIRED and the public config to recover', async () => {
    const { guard } = createGuard({ active: true })

    await expect(
      guard.canActivate(contextFor('guarded', { headers: {} })),
    ).rejects.toMatchObject({
      code: 'CAPTCHA_REQUIRED',
      details: { provider: 'turnstile', siteKey: 'site' },
    })
  })

  it('rejects a token that fails verification with CAPTCHA_FAILED', async () => {
    const { guard } = createGuard({ active: true, verified: false })

    await expect(
      guard.canActivate(
        contextFor('guarded', { headers: { 'x-captcha-token': 'bad' } }),
      ),
    ).rejects.toMatchObject({ code: 'CAPTCHA_FAILED' })
  })

  it('verifies the header token for the decorated scene', async () => {
    const { guard, captchaService } = createGuard({ active: true })

    await expect(
      guard.canActivate(
        contextFor('guarded', {
          headers: { 'x-captcha-token': 'good' },
          ip: '203.0.113.7',
        }),
      ),
    ).resolves.toBe(true)
    expect(captchaService.verify).toHaveBeenCalledWith('good', '203.0.113.7')
  })
})
