import { afterEach, describe, expect, it, vi } from 'vitest'

import { CaptchaService } from '~/modules/captcha/captcha.service'

type CaptchaConfig = {
  enable?: boolean
  provider?: 'turnstile'
  siteKey?: string
  secretKey?: string
  scenes?: { friendLink?: boolean; guestComment?: boolean }
}

const ready: CaptchaConfig = {
  enable: true,
  provider: 'turnstile',
  siteKey: 'site',
  secretKey: 'secret',
  scenes: { friendLink: true, guestComment: false },
}

function createService(config: CaptchaConfig) {
  const configsService = { get: vi.fn(async () => config) }
  return new CaptchaService(configsService as any)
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

describe('CaptchaService', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it.each([
    ['the master switch is off', { ...ready, enable: false }],
    ['the site key is missing', { ...ready, siteKey: '' }],
    ['the secret key is missing', { ...ready, secretKey: '' }],
    ['the scene switch is off', { ...ready, scenes: { friendLink: false } }],
    ['no scenes are configured', { ...ready, scenes: undefined }],
  ])('publishes no config when %s', async (_, config) => {
    await expect(createService(config).getPublicConfig()).resolves.toBeNull()
  })

  it('lists a scene only when enabled, switched on and both keys are set', async () => {
    await expect(createService(ready).getPublicConfig()).resolves.toEqual({
      provider: 'turnstile',
      siteKey: 'site',
      scenes: ['friendLink'],
    })
  })

  it('publishes only the active scenes and never the secret key', async () => {
    const config = await createService({
      ...ready,
      scenes: { friendLink: true, guestComment: true },
    }).getPublicConfig()

    expect(config).toEqual({
      provider: 'turnstile',
      siteKey: 'site',
      scenes: ['friendLink', 'guestComment'],
    })
  })


  it('sends the secret, token and client IP to siteverify', async () => {
    const fetchMock = stubSiteverify({ success: true })

    await expect(
      createService(ready).verify('token', '203.0.113.7'),
    ).resolves.toBe(true)

    const [url, init] = fetchMock.mock.calls[0] as unknown as [
      string,
      RequestInit,
    ]
    expect(url).toBe('https://challenges.cloudflare.com/turnstile/v0/siteverify')
    expect(JSON.parse(init.body as string)).toEqual({
      secret: 'secret',
      response: 'token',
      remoteip: '203.0.113.7',
    })
  })

  it.each([
    ['rejects the token', () => stubSiteverify({ success: false })],
    ['returns a non-JSON body', () => vi.stubGlobal('fetch', vi.fn(async () => new Response('oops')))],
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
    await expect(createService(ready).verify('token', '1.1.1.1')).resolves.toBe(
      false,
    )
  })
})
