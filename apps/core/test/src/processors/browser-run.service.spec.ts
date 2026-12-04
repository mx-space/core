import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import {
  BrowserRunNotConfiguredError,
  BrowserRunQueueTimeoutError,
  BrowserRunRequestError,
  BrowserRunService,
  BrowserRunTimeoutError,
} from '~/processors/browser-run'

const ACCOUNT_ID = 'acc-123'
const API_TOKEN = 'secret-token-value'
const ENDPOINT = `https://api.cloudflare.com/client/v4/accounts/${ACCOUNT_ID}/browser-run/snapshot`

function createService(browserRun: { accountId?: string; apiToken?: string }) {
  const configs = {
    get: vi.fn(async (key: string) => {
      if (key !== 'thirdPartyServiceIntegration') throw new Error(key)
      return { browserRun }
    }),
  }
  return new BrowserRunService(configs as any)
}

function jsonResponse(
  status: number,
  body: unknown,
  headers: Record<string, string> = {},
) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json', ...headers },
  })
}

function okSnapshot(extra: Record<string, unknown> = {}) {
  return jsonResponse(200, {
    success: true,
    result: {
      content: '<html><head><title>Hi</title></head></html>',
      ...extra,
    },
    meta: { status: 200, title: 'Hi' },
  })
}

let fetchMock: ReturnType<typeof vi.fn>

beforeEach(() => {
  fetchMock = vi.fn()
  vi.stubGlobal('fetch', fetchMock)
})

afterEach(() => {
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

describe('BrowserRunService.isConfigured', () => {
  it.each([
    [{ accountId: '', apiToken: '' }, false],
    [{ accountId: ACCOUNT_ID, apiToken: '' }, false],
    [{ accountId: '', apiToken: API_TOKEN }, false],
    [{ accountId: '  ', apiToken: API_TOKEN }, false],
    [{ accountId: ACCOUNT_ID, apiToken: API_TOKEN }, true],
  ])('%o -> %s', async (cfg, want) => {
    expect(await createService(cfg).isConfigured()).toBe(want)
  })
})

describe('BrowserRunService.snapshot', () => {
  it('refuses without credentials and never calls Cloudflare', async () => {
    const service = createService({ accountId: '', apiToken: '' })
    await expect(
      service.snapshot('https://example.com/', { timeoutMs: 5000 }),
    ).rejects.toBeInstanceOf(BrowserRunNotConfiguredError)
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('posts an HTML-only snapshot request and maps the response', async () => {
    fetchMock.mockResolvedValueOnce(okSnapshot())
    const service = createService({
      accountId: ACCOUNT_ID,
      apiToken: API_TOKEN,
    })

    const result = await service.snapshot('https://example.com/a', {
      timeoutMs: 90_000,
    })

    expect(fetchMock).toHaveBeenCalledTimes(1)
    const [url, init] = fetchMock.mock.calls[0]
    expect(url).toBe(ENDPOINT)
    expect(init.method).toBe('POST')
    expect(init.headers.Authorization).toBe(`Bearer ${API_TOKEN}`)
    const body = JSON.parse(init.body)
    expect(body.url).toBe('https://example.com/a')
    expect(body.formats).toEqual(['content', 'links'])
    expect(body.screenshotOptions).toBeUndefined()
    expect(body.gotoOptions).toEqual({
      waitUntil: 'networkidle2',
      timeout: 60_000,
    })
    expect(body.viewport).toEqual({ width: 1280, height: 720 })
    expect(typeof body.userAgent).toBe('string')
    expect(body.setExtraHTTPHeaders['Accept-Language']).toMatch(/zh-CN/)

    expect(result).toEqual({
      html: '<html><head><title>Hi</title></head></html>',
      status: 200,
      title: 'Hi',
    })
  })

  it('requests and decodes a jpeg screenshot when asked', async () => {
    const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3])
    fetchMock.mockResolvedValueOnce(
      okSnapshot({ screenshot: jpeg.toString('base64') }),
    )
    const service = createService({
      accountId: ACCOUNT_ID,
      apiToken: API_TOKEN,
    })

    const result = await service.snapshot('https://example.com/', {
      timeoutMs: 20_000,
      screenshot: true,
    })

    const body = JSON.parse(fetchMock.mock.calls[0][1].body)
    expect(body.formats).toEqual(['content', 'screenshot'])
    expect(body.screenshotOptions).toEqual({ type: 'jpeg', quality: 90 })
    expect(body.gotoOptions.timeout).toBeLessThanOrEqual(20_000)
    expect(body.gotoOptions.timeout).toBeGreaterThan(15_000)
    expect(result.screenshot?.equals(jpeg)).toBe(true)
  })

  it('reads meta nested under result as well', async () => {
    fetchMock.mockResolvedValueOnce(
      jsonResponse(200, {
        success: true,
        result: { content: '<p>x</p>', meta: { status: 404, title: 'Nope' } },
      }),
    )
    const service = createService({
      accountId: ACCOUNT_ID,
      apiToken: API_TOKEN,
    })
    const result = await service.snapshot('https://example.com/', {
      timeoutMs: 5000,
    })
    expect(result.status).toBe(404)
    expect(result.title).toBe('Nope')
  })

  it('surfaces Cloudflare errors without leaking the token', async () => {
    fetchMock.mockResolvedValueOnce(
      jsonResponse(400, {
        success: false,
        errors: [{ code: 5006, message: 'Invalid url' }],
      }),
    )
    const service = createService({
      accountId: ACCOUNT_ID,
      apiToken: API_TOKEN,
    })
    const error = await service
      .snapshot('https://example.com/', { timeoutMs: 5000 })
      .catch((e) => e)
    expect(error).toBeInstanceOf(BrowserRunRequestError)
    expect(error.httpStatus).toBe(400)
    expect(error.code).toBe('5006')
    expect(error.message).toContain('Invalid url')
    expect(error.message).not.toContain(API_TOKEN)
  })

  it('treats success:false on HTTP 200 as an error', async () => {
    fetchMock.mockResolvedValueOnce(
      jsonResponse(200, {
        success: false,
        errors: [{ code: 1, message: 'boom' }],
      }),
    )
    const service = createService({
      accountId: ACCOUNT_ID,
      apiToken: API_TOKEN,
    })
    await expect(
      service.snapshot('https://example.com/', { timeoutMs: 5000 }),
    ).rejects.toBeInstanceOf(BrowserRunRequestError)
  })

  it('retries once after a 429 honoring Retry-After', async () => {
    fetchMock
      .mockResolvedValueOnce(
        jsonResponse(
          429,
          {
            success: false,
            errors: [{ code: 2001, message: 'Rate limit exceeded' }],
          },
          { 'retry-after': '0' },
        ),
      )
      .mockResolvedValueOnce(okSnapshot())
    const service = createService({
      accountId: ACCOUNT_ID,
      apiToken: API_TOKEN,
    })
    const result = await service.snapshot('https://example.com/', {
      timeoutMs: 5000,
    })
    expect(fetchMock).toHaveBeenCalledTimes(2)
    expect(result.status).toBe(200)
  })

  it('gives up after the second 429', async () => {
    const limited = () =>
      jsonResponse(
        429,
        {
          success: false,
          errors: [{ code: 2001, message: 'Rate limit exceeded' }],
        },
        { 'retry-after': '0' },
      )
    fetchMock.mockImplementation(async () => limited())
    const service = createService({
      accountId: ACCOUNT_ID,
      apiToken: API_TOKEN,
    })
    const error = await service
      .snapshot('https://example.com/', { timeoutMs: 5000 })
      .catch((e) => e)
    expect(fetchMock).toHaveBeenCalledTimes(2)
    expect(error).toBeInstanceOf(BrowserRunRequestError)
    expect(error.httpStatus).toBe(429)
  })

  it('does not wait for a Retry-After beyond the remaining budget', async () => {
    fetchMock.mockResolvedValueOnce(
      jsonResponse(
        429,
        {
          success: false,
          errors: [{ code: 2001, message: 'Rate limit exceeded' }],
        },
        { 'retry-after': '30' },
      ),
    )
    const service = createService({
      accountId: ACCOUNT_ID,
      apiToken: API_TOKEN,
    })
    const started = Date.now()
    const error = await service
      .snapshot('https://example.com/', { timeoutMs: 2000 })
      .catch((e) => e)
    expect(Date.now() - started).toBeLessThan(1000)
    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(error).toBeInstanceOf(BrowserRunRequestError)
  })

  it('times out a hung request', async () => {
    fetchMock.mockImplementation(
      (_url: string, init: RequestInit) =>
        new Promise((_resolve, reject) => {
          init.signal?.addEventListener('abort', () =>
            reject(init.signal?.reason),
          )
        }),
    )
    const service = createService({
      accountId: ACCOUNT_ID,
      apiToken: API_TOKEN,
    })
    await expect(
      service.snapshot('https://example.com/', { timeoutMs: 50 }),
    ).rejects.toBeInstanceOf(BrowserRunTimeoutError)
  })

  it('stops when the caller aborts', async () => {
    fetchMock.mockImplementation(
      (_url: string, init: RequestInit) =>
        new Promise((_resolve, reject) => {
          init.signal?.addEventListener('abort', () =>
            reject(init.signal?.reason),
          )
        }),
    )
    const service = createService({
      accountId: ACCOUNT_ID,
      apiToken: API_TOKEN,
    })
    const ac = new AbortController()
    const pending = service.snapshot('https://example.com/', {
      timeoutMs: 10_000,
      signal: ac.signal,
    })
    ac.abort()
    await expect(pending).rejects.toBeTruthy()
  })

  it('runs at most two requests at once and releases slots on failure', async () => {
    const resolvers: Array<(r: Response) => void> = []
    fetchMock.mockImplementation(
      () => new Promise<Response>((resolve) => resolvers.push(resolve)),
    )
    const service = createService({
      accountId: ACCOUNT_ID,
      apiToken: API_TOKEN,
    })
    const calls = [1, 2, 3].map(() =>
      service
        .snapshot('https://example.com/', { timeoutMs: 5000 })
        .catch((e) => e),
    )
    await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2))
    await new Promise((r) => setTimeout(r, 20))
    expect(fetchMock).toHaveBeenCalledTimes(2)

    resolvers[0](
      jsonResponse(500, {
        success: false,
        errors: [{ code: 1, message: 'x' }],
      }),
    )
    await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(3))
    resolvers[1](okSnapshot())
    resolvers[2](okSnapshot())
    const results = await Promise.all(calls)
    expect(results[0]).toBeInstanceOf(BrowserRunRequestError)
    expect(results[1].status).toBe(200)
    expect(results[2].status).toBe(200)
  })

  it('labels a timeout spent waiting for a slot as a queue timeout', async () => {
    fetchMock.mockImplementation(
      (_url: string, init: RequestInit) =>
        new Promise((_resolve, reject) => {
          init.signal?.addEventListener('abort', () =>
            reject(init.signal?.reason),
          )
        }),
    )
    const service = createService({
      accountId: ACCOUNT_ID,
      apiToken: API_TOKEN,
    })
    const holders = [1, 2].map(() =>
      service
        .snapshot('https://example.com/', { timeoutMs: 500 })
        .catch((e) => e),
    )
    await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2))
    const queued = await service
      .snapshot('https://example.com/', { timeoutMs: 50 })
      .catch((e) => e)
    expect(queued).toBeInstanceOf(BrowserRunQueueTimeoutError)
    expect(fetchMock).toHaveBeenCalledTimes(2)
    const held = await Promise.all(holders)
    expect(held[0]).toBeInstanceOf(BrowserRunTimeoutError)
    expect(held[0]).not.toBeInstanceOf(BrowserRunQueueTimeoutError)
  })

  it('exposes the final URL Cloudflare reports', async () => {
    fetchMock.mockResolvedValueOnce(
      jsonResponse(200, {
        success: true,
        result: { content: '<p>x</p>', links: [] },
        meta: { status: 200, title: 'GitHub', finalUrl: 'https://github.com/' },
      }),
    )
    const service = createService({
      accountId: ACCOUNT_ID,
      apiToken: API_TOKEN,
    })
    const result = await service.snapshot('http://github.com/', {
      timeoutMs: 5000,
    })
    expect(result.finalUrl).toBe('https://github.com/')
  })

  it('keeps Cloudflare navigation failures as request errors with their detail', async () => {
    fetchMock.mockResolvedValueOnce(
      jsonResponse(422, {
        success: false,
        errors: [
          {
            code: 5006,
            message: 'Network connection closed.',
            detail: 'Can also happen due to failure to resolve DNS.',
          },
        ],
      }),
    )
    const service = createService({
      accountId: ACCOUNT_ID,
      apiToken: API_TOKEN,
    })
    const error = await service
      .snapshot('https://nope.invalid/', { timeoutMs: 5000 })
      .catch((e) => e)
    expect(error).toBeInstanceOf(BrowserRunRequestError)
    expect(error.httpStatus).toBe(422)
    expect(error.code).toBe('5006')
    expect(error.detail).toBe('Network connection closed.')
  })
})
