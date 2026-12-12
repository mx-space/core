import { Logger } from '@nestjs/common'
import { afterEach, describe, expect, it, vi } from 'vitest'

import {
  toCaptchaPublicConfig,
  verifyTurnstileToken,
} from '~/modules/captcha/captcha.util'

const ready = {
  enable: true,
  provider: 'turnstile' as const,
  siteKey: 'site',
  secretKey: 'secret',
  scenes: { friendLink: true, guestComment: false },
}

function stubSiteverify(body: unknown) {
  const fetchMock = vi.fn(
    async () =>
      new Response(JSON.stringify(body), {
        headers: { 'content-type': 'application/json' },
      }),
  )
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

describe('toCaptchaPublicConfig', () => {
  it.each([
    ['the master switch is off', { ...ready, enable: false }],
    ['the site key is missing', { ...ready, siteKey: '' }],
    ['the secret key is missing', { ...ready, secretKey: '' }],
    ['every scene is off', { ...ready, scenes: { friendLink: false } }],
    ['no scenes are configured', { ...ready, scenes: undefined }],
    ['the section is absent', undefined],
  ])('publishes no config when %s', (_, options) => {
    expect(toCaptchaPublicConfig(options)).toBeNull()
  })

  it('lists only the active scenes and never the secret key', () => {
    expect(
      toCaptchaPublicConfig({
        ...ready,
        scenes: { friendLink: true, guestComment: true },
      }),
    ).toEqual({
      provider: 'turnstile',
      siteKey: 'site',
      scenes: ['friendLink', 'guestComment'],
    })
  })
})

describe('verifyTurnstileToken', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  it('logs the error codes Cloudflare returns with a rejection', async () => {
    const warn = vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => {})
    stubSiteverify({ success: false, 'error-codes': ['invalid-input-secret'] })

    await expect(
      verifyTurnstileToken('wrong-secret', 'token', '1.1.1.1'),
    ).resolves.toBe(false)
    expect(warn).toHaveBeenCalledWith(
      expect.stringContaining('invalid-input-secret'),
    )
  })

  it('sends the secret, token and client IP to siteverify', async () => {
    const fetchMock = stubSiteverify({ success: true })

    await expect(
      verifyTurnstileToken('secret', 'token', '203.0.113.7'),
    ).resolves.toBe(true)

    const [url, init] = fetchMock.mock.calls[0] as unknown as [
      string,
      RequestInit,
    ]
    expect(url).toBe(
      'https://challenges.cloudflare.com/turnstile/v0/siteverify',
    )
    expect(JSON.parse(init.body as string)).toEqual({
      secret: 'secret',
      response: 'token',
      remoteip: '203.0.113.7',
    })
  })

  it.each([
    ['rejects the token', () => stubSiteverify({ success: false })],
    [
      'returns a non-JSON body',
      () => vi.stubGlobal('fetch', vi.fn(async () => new Response('oops'))),
    ],
    [
      'is unreachable',
      () =>
        vi.stubGlobal(
          'fetch',
          vi.fn(async () => {
            throw new TypeError('fetch failed')
          }),
        ),
    ],
  ])('fails verification when Cloudflare %s', async (_, stub) => {
    stub()
    await expect(
      verifyTurnstileToken('secret', 'token', '1.1.1.1'),
    ).resolves.toBe(false)
  })
})
