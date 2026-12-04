import { describe, expect, it, vi } from 'vitest'

import {
  ChallengeBlockedError,
  type EnrichmentResult,
} from '~/modules/enrichment/enrichment.types'
import { BrowserFetchService } from '~/modules/enrichment/providers/open-graph/browser-fetch.service'
import {
  BrowserRunNotConfiguredError,
  type BrowserRunSnapshot,
  type BrowserRunSnapshotOptions,
  BrowserRunTimeoutError,
} from '~/processors/browser-run'
import { UnsafeUrlError } from '~/utils/url-guard'

vi.mock('node:dns/promises', async () => {
  const actual =
    await vi.importActual<typeof import('node:dns/promises')>(
      'node:dns/promises',
    )
  return {
    ...actual,
    lookup: vi.fn(async () => [{ address: '93.184.216.34', family: 4 }]),
  }
})

const PAGE_URL = 'https://example.com/post'
const CLEAN_HTML =
  '<html><head><title>Post</title><meta property="og:title" content="Post"></head></html>'
const CHALLENGE_HTML =
  '<html><head><title>Just a moment...</title></head><body>cf</body></html>'
const JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 9, 9])

type SnapshotStep =
  | Partial<BrowserRunSnapshot>
  | Error
  | ((opts: BrowserRunSnapshotOptions) => Partial<BrowserRunSnapshot> | Error)

function createBrowserRun(steps: SnapshotStep[]) {
  const calls: Array<{ url: string; opts: BrowserRunSnapshotOptions }> = []
  const browserRun = {
    snapshot: vi.fn(async (url: string, opts: BrowserRunSnapshotOptions) => {
      calls.push({ url, opts })
      const step = steps.shift()
      if (!step) throw new Error('unexpected snapshot call')
      const value = typeof step === 'function' ? step(opts) : step
      if (value instanceof Error) throw value
      return {
        html: CLEAN_HTML,
        status: 200,
        title: 'Post',
        ...value,
      } satisfies BrowserRunSnapshot
    }),
  }
  const service = new BrowserFetchService(browserRun as any)
  return { service, calls }
}

const baseOpts = { timeoutMs: 25_000, maxBodyBytes: 524_288 }

describe('BrowserFetchService.fetchHtml', () => {
  it('returns the rendered HTML from one snapshot without a screenshot', async () => {
    const { service, calls } = createBrowserRun([{}])
    const result = await service.fetchHtml(PAGE_URL, baseOpts)
    expect(result).toEqual({
      finalUrl: PAGE_URL,
      contentType: 'text/html',
      body: CLEAN_HTML,
      truncated: false,
    })
    expect(calls).toHaveLength(1)
    expect(calls[0].url).toBe(PAGE_URL)
    expect(calls[0].opts.screenshot).not.toBe(true)
    expect(calls[0].opts.timeoutMs).toBe(25_000)
  })

  it('truncates HTML past maxBodyBytes', async () => {
    const { service } = createBrowserRun([{ html: 'a'.repeat(50) }])
    const result = await service.fetchHtml(PAGE_URL, {
      timeoutMs: 1000,
      maxBodyBytes: 10,
    })
    expect(result.body).toBe('a'.repeat(10))
    expect(result.truncated).toBe(true)
  })

  it('rejects unsafe URLs before calling Browser Run', async () => {
    const { service, calls } = createBrowserRun([{}])
    await expect(
      service.fetchHtml('file:///etc/passwd', baseOpts),
    ).rejects.toBeInstanceOf(UnsafeUrlError)
    expect(calls).toHaveLength(0)
  })

  it.each([403, 404, 500, 503])(
    'throws when the page answers HTTP %i',
    async (status) => {
      const { service } = createBrowserRun([{ status, html: CLEAN_HTML }])
      await expect(service.fetchHtml(PAGE_URL, baseOpts)).rejects.toThrow(
        `browser navigation returned HTTP ${status} for ${PAGE_URL}`,
      )
    },
  )

  it('accepts a snapshot whose status is unknown', async () => {
    const { service } = createBrowserRun([{ status: null }])
    const result = await service.fetchHtml(PAGE_URL, baseOpts)
    expect(result.body).toBe(CLEAN_HTML)
  })

  it('retries once on a challenge page and returns the clean retry', async () => {
    const { service, calls } = createBrowserRun([
      { html: CHALLENGE_HTML, title: 'Just a moment...' },
      {},
    ])
    const result = await service.fetchHtml(PAGE_URL, baseOpts)
    expect(result.body).toBe(CLEAN_HTML)
    expect(calls).toHaveLength(2)
  })

  it('throws ChallengeBlockedError when the retry is still a challenge', async () => {
    const { service, calls } = createBrowserRun([
      { html: CHALLENGE_HTML, title: 'Just a moment...' },
      { html: CHALLENGE_HTML, title: 'Just a moment...' },
    ])
    await expect(service.fetchHtml(PAGE_URL, baseOpts)).rejects.toBeInstanceOf(
      ChallengeBlockedError,
    )
    expect(calls).toHaveLength(2)
  })

  it('detects a challenge from the body when the title is clean', async () => {
    const { service } = createBrowserRun([
      { html: '<html><body>Verify you are human</body></html>', title: 'Site' },
      { html: '<html><body>Verify you are human</body></html>', title: 'Site' },
    ])
    await expect(service.fetchHtml(PAGE_URL, baseOpts)).rejects.toBeInstanceOf(
      ChallengeBlockedError,
    )
  })

  it('explains how to recover when Browser Run is not configured', async () => {
    const { service } = createBrowserRun([new BrowserRunNotConfiguredError()])
    await expect(service.fetchHtml(PAGE_URL, baseOpts)).rejects.toThrow(
      /fetchMode = "fetch"/,
    )
  })

  it('propagates Browser Run timeouts', async () => {
    const { service } = createBrowserRun([new BrowserRunTimeoutError(25_000)])
    await expect(service.fetchHtml(PAGE_URL, baseOpts)).rejects.toThrow(
      /timed out/,
    )
  })
})

describe('BrowserFetchService final URL', () => {
  it('reports the final URL Browser Run landed on', async () => {
    const { service } = createBrowserRun([
      { finalUrl: 'https://example.com/post/' },
    ])
    const result = await service.fetchHtml(PAGE_URL, baseOpts)
    expect(result.finalUrl).toBe('https://example.com/post/')
  })

  it('falls back to the requested URL when the final URL is not http(s)', async () => {
    const { service } = createBrowserRun([
      { finalUrl: 'chrome-error://chromewebdata/' },
    ])
    const result = await service.fetchHtml(PAGE_URL, baseOpts)
    expect(result.finalUrl).toBe(PAGE_URL)
  })
})

describe('BrowserFetchService.fetchPage', () => {
  it('captures the screenshot in the same snapshot when always requested', async () => {
    const { service, calls } = createBrowserRun([{ screenshot: JPEG }])
    const result = await service.fetchPage(PAGE_URL, {
      ...baseOpts,
      captureScreenshot: true,
    })
    expect(calls).toHaveLength(1)
    expect(calls[0].opts.screenshot).toBe(true)
    expect(result.screenshotBytes?.equals(JPEG)).toBe(true)
    expect(result.html.body).toBe(CLEAN_HTML)
  })

  it('skips the screenshot when captureScreenshot is false', async () => {
    const { service, calls } = createBrowserRun([{}])
    const result = await service.fetchPage(PAGE_URL, {
      ...baseOpts,
      captureScreenshot: false,
    })
    expect(calls).toHaveLength(1)
    expect(calls[0].opts.screenshot).not.toBe(true)
    expect(result.screenshotBytes).toBeUndefined()
  })

  it('asks the predicate first and takes a second snapshot only when it says yes', async () => {
    const { service, calls } = createBrowserRun([{}, { screenshot: JPEG }])
    const predicate = vi.fn(async () => true)
    const result = await service.fetchPage(PAGE_URL, {
      ...baseOpts,
      captureScreenshot: predicate,
    })
    expect(predicate).toHaveBeenCalledWith(
      expect.objectContaining({ body: CLEAN_HTML, finalUrl: PAGE_URL }),
    )
    expect(calls).toHaveLength(2)
    expect(calls[0].opts.screenshot).not.toBe(true)
    expect(calls[1].opts.screenshot).toBe(true)
    expect(calls[1].opts.timeoutMs).toBe(25_000)
    expect(result.screenshotBytes?.equals(JPEG)).toBe(true)
  })

  it('takes a single snapshot when the predicate declines', async () => {
    const { service, calls } = createBrowserRun([{}])
    const result = await service.fetchPage(PAGE_URL, {
      ...baseOpts,
      captureScreenshot: async () => false,
    })
    expect(calls).toHaveLength(1)
    expect(result.screenshotBytes).toBeUndefined()
  })

  it('treats a throwing predicate as no screenshot', async () => {
    const { service, calls } = createBrowserRun([{}])
    const result = await service.fetchPage(PAGE_URL, {
      ...baseOpts,
      captureScreenshot: async () => {
        throw new Error('parse failed')
      },
    })
    expect(calls).toHaveLength(1)
    expect(result.screenshotBytes).toBeUndefined()
  })

  it('keeps the HTML when the screenshot snapshot fails', async () => {
    const { service } = createBrowserRun([{}, new Error('cf 500')])
    const result = await service.fetchPage(PAGE_URL, {
      ...baseOpts,
      captureScreenshot: async () => true,
    })
    expect(result.html.body).toBe(CLEAN_HTML)
    expect(result.screenshotBytes).toBeUndefined()
  })
})

describe('WeakMap screenshot channel', () => {
  it('returns attached bytes once', () => {
    const { service } = createBrowserRun([])
    const result = {} as EnrichmentResult
    service.attachScreenshotBytes(result, JPEG)
    expect(service.takeScreenshotBytes(result)).toBe(JPEG)
    expect(service.takeScreenshotBytes(result)).toBeUndefined()
  })
})
