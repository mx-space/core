import { describe, expect, it } from 'vitest'

import { BrowserFetchService } from '~/modules/enrichment/providers/open-graph/browser-fetch.service'
import { LinkHealthService } from '~/modules/link/link-health.service'
import { BrowserRunService } from '~/processors/browser-run'

const accountId = process.env.CF_BROWSER_RUN_ACCOUNT_ID
const apiToken = process.env.CF_BROWSER_RUN_API_TOKEN

function createBrowserRun() {
  const configs = {
    get: async () => ({ browserRun: { accountId, apiToken } }),
  }
  return new BrowserRunService(configs as any)
}

describe.skipIf(!accountId || !apiToken)(
  'Cloudflare Browser Run (live)',
  () => {
    it('renders a page with its final URL and a jpeg screenshot', async () => {
      const browserFetch = new BrowserFetchService(createBrowserRun())
      const { html, screenshotBytes } = await browserFetch.fetchPage(
        'http://example.com/',
        {
          timeoutMs: 45_000,
          maxBodyBytes: 524_288,
          captureScreenshot: async () => true,
        },
      )
      expect(html.finalUrl).toBe('https://example.com/')
      expect(html.body).toContain('<title>Example Domain</title>')
      expect(screenshotBytes?.subarray(0, 3)).toEqual(
        Buffer.from([0xff, 0xd8, 0xff]),
      )
    }, 120_000)

    it('rejects a page the target answers with 404', async () => {
      const browserFetch = new BrowserFetchService(createBrowserRun())
      await expect(
        browserFetch.fetchHtml(
          'https://github.com/mx-space-nonexistent-xyz-404',
          {
            timeoutMs: 45_000,
            maxBodyBytes: 524_288,
          },
        ),
      ).rejects.toThrow('browser navigation returned HTTP 404')
    }, 120_000)

    it('blames an unreachable friend site rather than Browser Run', async () => {
      const health = new LinkHealthService(createBrowserRun())
      const result = await health.check(
        'https://mx-space-nonexistent-host-xyz.invalid/',
      )
      expect(result.status).toBe('ERROR')
      expect(result.message).toContain('Browser Run could not load the page')
    }, 120_000)
  },
)
