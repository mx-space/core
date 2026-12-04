import { createServer, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'

import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

import { LinkHealthService } from '~/modules/link/link-health.service'
import {
  BrowserRunRequestError,
  type BrowserRunSnapshot,
  BrowserRunTimeoutError,
} from '~/processors/browser-run'

let server: Server
let base: string
let hits: Record<string, number>

beforeAll(async () => {
  hits = {}
  server = createServer((req, res) => {
    const path = req.url ?? '/'
    hits[path] = (hits[path] ?? 0) + 1
    if (path === '/ok') {
      res.writeHead(200, { 'content-type': 'text/html' })
      res.end('<html><head><title>Friend</title></head></html>')
    } else if (path === '/moved') {
      res.writeHead(302, { location: '/ok' })
      res.end()
    } else if (path === '/challenge') {
      res.writeHead(403, { 'content-type': 'text/html' })
      res.end('<html><head><title>Just a moment...</title></head></html>')
    } else if (path === '/nginx-403') {
      res.writeHead(403, { 'content-type': 'text/html' })
      res.end(
        '<html><head><title>403 Forbidden</title></head><body><center><h1>403 Forbidden</h1></center><hr><center>nginx</center></body></html>',
      )
    } else if (path === '/s3-denied') {
      res.writeHead(403, { 'content-type': 'application/xml' })
      res.end(
        '<?xml version="1.0"?><Error><Code>AccessDenied</Code><Message>Access Denied</Message></Error>',
      )
    } else if (path === '/cf-mitigated') {
      res.writeHead(403, {
        'content-type': 'text/html',
        'cf-mitigated': 'challenge',
      })
      res.end('<html><head><title>Checking</title></head></html>')
    } else if (path === '/js-only') {
      res.writeHead(403, { 'content-type': 'text/html' })
      res.end('<html><head><title>Forbidden</title></head></html>')
    } else {
      res.writeHead(404, { 'content-type': 'text/html' })
      res.end('<html><head><title>Not found</title></head></html>')
    }
  })
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
})

afterAll(async () => {
  await new Promise((resolve) => server.close(resolve))
})

function createBrowserRun(options: {
  configured: boolean
  snapshot?: (url: string) => Partial<BrowserRunSnapshot> | Error
}) {
  const snapshot = vi.fn(async (url: string) => {
    const value = options.snapshot?.(url) ?? {}
    if (value instanceof Error) throw value
    return { html: '<html></html>', status: 200, title: '', ...value }
  })
  return {
    browserRun: {
      isConfigured: vi.fn(async () => options.configured),
      snapshot,
    },
    snapshot,
  }
}

describe('LinkHealthService.check', () => {
  it('reports a reachable site from plain HTTP without Browser Run', async () => {
    const { browserRun, snapshot } = createBrowserRun({ configured: true })
    const service = new LinkHealthService(browserRun as any)
    expect(await service.check(`${base}/ok`)).toEqual({
      status: 200,
      finalUrl: `${base}/ok`,
    })
    expect(snapshot).not.toHaveBeenCalled()
  })

  it('follows redirects and reports the final URL', async () => {
    const { browserRun } = createBrowserRun({ configured: false })
    const service = new LinkHealthService(browserRun as any)
    expect(await service.check(`${base}/moved`)).toEqual({
      status: 200,
      finalUrl: `${base}/ok`,
    })
  })

  it('treats an HTTP challenge page as alive without Browser Run', async () => {
    const { browserRun, snapshot } = createBrowserRun({ configured: true })
    const service = new LinkHealthService(browserRun as any)
    expect(await service.check(`${base}/challenge`)).toEqual({
      status: 403,
      finalUrl: `${base}/challenge`,
    })
    expect(snapshot).not.toHaveBeenCalled()
  })

  it('keeps the HTTP failure when Browser Run is not configured', async () => {
    const { browserRun, snapshot } = createBrowserRun({ configured: false })
    const service = new LinkHealthService(browserRun as any)
    expect(await service.check(`${base}/gone`)).toEqual({
      status: 404,
      message: 'HTTP 404',
      finalUrl: `${base}/gone`,
    })
    expect(snapshot).not.toHaveBeenCalled()
  })

  it('lets Browser Run rescue a page plain HTTP could not load', async () => {
    const { browserRun, snapshot } = createBrowserRun({
      configured: true,
      snapshot: () => ({ status: 200 }),
    })
    const service = new LinkHealthService(browserRun as any)
    expect(await service.check(`${base}/js-only`)).toEqual({ status: 200 })
    expect(snapshot).toHaveBeenCalledWith(
      `${base}/js-only`,
      expect.objectContaining({ timeoutMs: 15_000 }),
    )
  })

  it('reports the Browser Run status when the page is dead there too', async () => {
    const { browserRun } = createBrowserRun({
      configured: true,
      snapshot: () => ({ status: 404 }),
    })
    const service = new LinkHealthService(browserRun as any)
    expect(await service.check(`${base}/gone`)).toEqual({
      status: 404,
      message: 'HTTP 404',
    })
  })

  it('treats a Browser Run challenge page as alive', async () => {
    const { browserRun } = createBrowserRun({
      configured: true,
      snapshot: () => ({
        status: 403,
        title: 'Attention Required! | Cloudflare',
        html: '<html><head><title>Attention Required! | Cloudflare</title></head></html>',
      }),
    })
    const service = new LinkHealthService(browserRun as any)
    expect(await service.check(`${base}/js-only`)).toEqual({ status: 403 })
  })

  it('keeps the HTTP failure when Browser Run returns no status', async () => {
    const { browserRun } = createBrowserRun({
      configured: true,
      snapshot: () => ({ status: null }),
    })
    const service = new LinkHealthService(browserRun as any)
    expect(await service.check(`${base}/js-only`)).toEqual({
      status: 403,
      message: 'HTTP 403',
      finalUrl: `${base}/js-only`,
    })
  })

  it.each([
    [new BrowserRunRequestError(429, '2001', 'Rate limit exceeded'), '2001'],
    [new BrowserRunRequestError(401, undefined, ''), 'HTTP 401'],
    [new BrowserRunTimeoutError(15_000), 'timeout'],
  ])(
    'marks Browser Run failures apart from the site failure (%s)',
    async (error, code) => {
      const { browserRun } = createBrowserRun({
        configured: true,
        snapshot: () => error,
      })
      const service = new LinkHealthService(browserRun as any)
      expect(await service.check(`${base}/js-only`)).toEqual({
        status: 403,
        message: `HTTP 403; Browser Run unavailable: ${code}`,
        finalUrl: `${base}/js-only`,
      })
    },
  )

  it('reports network failures as ERROR', async () => {
    const closed = createServer()
    await new Promise<void>((resolve) => closed.listen(0, '127.0.0.1', resolve))
    const port = (closed.address() as AddressInfo).port
    await new Promise((resolve) => closed.close(resolve))

    const { browserRun } = createBrowserRun({ configured: false })
    const service = new LinkHealthService(browserRun as any)
    const result = await service.check(`http://127.0.0.1:${port}/`)
    expect(result.status).toBe('ERROR')
    expect(result.message).toBeTruthy()
  })

  it('rejects non-http URLs without probing', async () => {
    const { browserRun, snapshot } = createBrowserRun({ configured: true })
    const service = new LinkHealthService(browserRun as any)
    const result = await service.check('ftp://example.com/')
    expect(result.status).toBe('ERROR')
    expect(result.message).toMatch(/protocol/i)
    expect(snapshot).not.toHaveBeenCalled()
  })
})

describe('LinkHealthService challenge detection', () => {
  it.each(['/nginx-403', '/s3-denied'])(
    'does not mistake a generic denial page (%s) for a challenge',
    async (path) => {
      const { browserRun } = createBrowserRun({ configured: false })
      const service = new LinkHealthService(browserRun as any)
      expect(await service.check(`${base}${path}`)).toEqual({
        status: 403,
        message: 'HTTP 403',
        finalUrl: `${base}${path}`,
      })
    },
  )

  it('treats a cf-mitigated challenge response as alive', async () => {
    const { browserRun } = createBrowserRun({ configured: false })
    const service = new LinkHealthService(browserRun as any)
    expect(await service.check(`${base}/cf-mitigated`)).toEqual({
      status: 403,
      finalUrl: `${base}/cf-mitigated`,
    })
  })

  it('does not count a generic denial from Browser Run as alive', async () => {
    const { browserRun } = createBrowserRun({
      configured: true,
      snapshot: () => ({
        status: 403,
        title: '403 Forbidden',
        html: '<html><head><title>403 Forbidden</title></head></html>',
      }),
    })
    const service = new LinkHealthService(browserRun as any)
    expect(await service.check(`${base}/js-only`)).toEqual({
      status: 403,
      message: 'HTTP 403',
    })
  })
})

describe('LinkHealthService network errors', () => {
  it('names the underlying network cause', async () => {
    const closed = createServer()
    await new Promise<void>((resolve) => closed.listen(0, '127.0.0.1', resolve))
    const port = (closed.address() as AddressInfo).port
    await new Promise((resolve) => closed.close(resolve))

    const { browserRun } = createBrowserRun({ configured: false })
    const service = new LinkHealthService(browserRun as any)
    const result = await service.check(`http://127.0.0.1:${port}/`)
    expect(result.status).toBe('ERROR')
    expect(result.message).toContain('ECONNREFUSED')
  })
})

describe('LinkHealthService Browser Run fan-out', () => {
  it('keeps at most two Browser Run probes in flight and starts each budget after it gets a slot', async () => {
    let inFlight = 0
    let peak = 0
    const releases: Array<() => void> = []
    const snapshot = vi.fn(
      () =>
        new Promise<BrowserRunSnapshot>((resolve) => {
          inFlight += 1
          peak = Math.max(peak, inFlight)
          releases.push(() => {
            inFlight -= 1
            resolve({ html: '', status: 200, title: '' })
          })
        }),
    )
    const browserRun = { isConfigured: vi.fn(async () => true), snapshot }
    const service = new LinkHealthService(browserRun as any)

    const pending = service.checkAll(
      Array.from({ length: 5 }, (_, i) => ({
        id: String(i),
        url: `${base}/js-only`,
      })),
    )
    while (snapshot.mock.calls.length < 5) {
      await vi.waitFor(() => expect(releases.length).toBeGreaterThan(0))
      releases.shift()!()
      await new Promise((r) => setTimeout(r, 5))
    }
    while (releases.length) releases.shift()!()
    const results = await pending

    expect(peak).toBe(2)
    expect(Object.values(results).every((r) => r.status === 200)).toBe(true)
  })
})

describe('LinkHealthService Browser Run outcomes', () => {
  it('keeps the final URL Browser Run reports when it rescues a link', async () => {
    const { browserRun } = createBrowserRun({
      configured: true,
      snapshot: () => ({ status: 200, finalUrl: `${base}/landing` }),
    })
    const service = new LinkHealthService(browserRun as any)
    expect(await service.check(`${base}/js-only`)).toEqual({
      status: 200,
      finalUrl: `${base}/landing`,
    })
  })

  it('blames the site, not Browser Run, when Browser Run cannot load the page', async () => {
    const { browserRun } = createBrowserRun({
      configured: true,
      snapshot: () =>
        new BrowserRunRequestError(422, '5006', 'Network connection closed.'),
    })
    const service = new LinkHealthService(browserRun as any)
    expect(await service.check(`${base}/js-only`)).toEqual({
      status: 403,
      message:
        'HTTP 403; Browser Run could not load the page: Network connection closed.',
      finalUrl: `${base}/js-only`,
    })
  })
})

describe('LinkHealthService.checkAll', () => {
  it('keys every link by id', async () => {
    const { browserRun } = createBrowserRun({ configured: false })
    const service = new LinkHealthService(browserRun as any)
    const result = await service.checkAll([
      { id: '1', url: `${base}/ok` },
      { id: '2', url: `${base}/gone` },
    ])
    expect(result).toEqual({
      '1': { id: '1', status: 200, finalUrl: `${base}/ok` },
      '2': {
        id: '2',
        status: 404,
        message: 'HTTP 404',
        finalUrl: `${base}/gone`,
      },
    })
  })
})
