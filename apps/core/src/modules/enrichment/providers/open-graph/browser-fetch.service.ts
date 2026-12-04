import { Injectable, Logger } from '@nestjs/common'

import {
  BrowserRunNotConfiguredError,
  type BrowserRunSnapshot,
  BrowserRunService,
} from '~/processors/browser-run'
import { assertHostnameSafe, parseAndValidateUrl } from '~/utils/url-guard'

import {
  ChallengeBlockedError,
  type EnrichmentResult,
} from '../../enrichment.types'
import {
  OG_CHALLENGE_RETRY_MAX,
  OG_CHALLENGE_SIGNATURES,
  OG_HTML_SCAN_HEAD_BYTES,
} from './og-browser-constants'
import type { SafeFetchOptions, SafeFetchResult } from './safe-fetch'

interface FetchPageResult {
  html: SafeFetchResult
  screenshotBytes?: Buffer
}

type CaptureScreenshotDecision =
  boolean | ((html: SafeFetchResult) => boolean | Promise<boolean>)

type BrowserFetchOptions = SafeFetchOptions & {
  signal?: AbortSignal
  captureScreenshot?: CaptureScreenshotDecision
}

@Injectable()
export class BrowserFetchService {
  private readonly logger = new Logger(BrowserFetchService.name)

  private readonly bytesByResult = new WeakMap<EnrichmentResult, Buffer>()

  constructor(private readonly browserRun: BrowserRunService) {}

  async fetchHtml(
    rawUrl: string,
    opts: BrowserFetchOptions,
  ): Promise<SafeFetchResult> {
    const { html } = await this.run(rawUrl, opts, false)
    return html
  }

  async fetchPage(
    rawUrl: string,
    opts: BrowserFetchOptions,
  ): Promise<FetchPageResult> {
    return this.run(rawUrl, opts, opts.captureScreenshot ?? true)
  }

  attachScreenshotBytes(result: EnrichmentResult, bytes: Buffer): void {
    this.bytesByResult.set(result, bytes)
  }

  takeScreenshotBytes(result: EnrichmentResult): Buffer | undefined {
    const buf = this.bytesByResult.get(result)
    this.bytesByResult.delete(result)
    return buf
  }

  private async run(
    rawUrl: string,
    opts: BrowserFetchOptions,
    captureScreenshot: CaptureScreenshotDecision,
  ): Promise<FetchPageResult> {
    const url = parseAndValidateUrl(rawUrl)
    await assertHostnameSafe(url.hostname)
    const pageUrl = url.toString()
    const screenshotInline = captureScreenshot === true

    let snapshot = await this.snapshot(pageUrl, opts, screenshotInline)
    let signature = detectChallenge(snapshot)
    for (
      let retries = 0;
      signature && retries < OG_CHALLENGE_RETRY_MAX;
      retries++
    ) {
      snapshot = await this.snapshot(pageUrl, opts, screenshotInline)
      signature = detectChallenge(snapshot)
    }
    if (signature) throw new ChallengeBlockedError(pageUrl, signature)

    const truncated = snapshot.html.length > opts.maxBodyBytes
    const html: SafeFetchResult = {
      finalUrl: resolveFinalUrl(snapshot.finalUrl) ?? pageUrl,
      contentType: 'text/html',
      body: truncated
        ? snapshot.html.slice(0, opts.maxBodyBytes)
        : snapshot.html,
      truncated,
    }

    if (screenshotInline) return { html, screenshotBytes: snapshot.screenshot }
    if (typeof captureScreenshot !== 'function') return { html }

    let shouldCapture: boolean
    try {
      shouldCapture = await captureScreenshot(html)
    } catch (error) {
      this.logger.debug(
        `screenshot decision predicate failed for ${pageUrl}: ${(error as Error).message}`,
      )
      shouldCapture = false
    }
    if (!shouldCapture) return { html }

    try {
      const withScreenshot = await this.snapshot(pageUrl, opts, true)
      return { html, screenshotBytes: withScreenshot.screenshot }
    } catch (error) {
      this.logger.debug(
        `screenshot capture failed for ${pageUrl}: ${(error as Error).message}`,
      )
      return { html }
    }
  }

  private async snapshot(
    pageUrl: string,
    opts: BrowserFetchOptions,
    screenshot: boolean,
  ): Promise<BrowserRunSnapshot> {
    let snapshot: BrowserRunSnapshot
    try {
      snapshot = await this.browserRun.snapshot(pageUrl, {
        timeoutMs: opts.timeoutMs,
        signal: opts.signal,
        screenshot,
      })
    } catch (error) {
      if (error instanceof BrowserRunNotConfiguredError) {
        throw new Error(
          `${error.message}. Configure thirdPartyServiceIntegration.browserRun or set thirdPartyServiceIntegration.openGraph.fetchMode = "fetch".`,
          { cause: error },
        )
      }
      throw error
    }
    if (snapshot.status !== null && snapshot.status >= 400) {
      throw new Error(
        `browser navigation returned HTTP ${snapshot.status} for ${pageUrl}`,
      )
    }
    return snapshot
  }
}

function resolveFinalUrl(raw: string | undefined): string | undefined {
  if (!raw) return undefined
  try {
    return parseAndValidateUrl(raw).toString()
  } catch {
    return undefined
  }
}

function detectChallenge(snapshot: BrowserRunSnapshot): string | null {
  const headHtml = snapshot.html.slice(0, OG_HTML_SCAN_HEAD_BYTES).toLowerCase()
  const title = snapshot.title.toLowerCase()
  for (const signature of OG_CHALLENGE_SIGNATURES) {
    if (title.includes(signature) || headHtml.includes(signature))
      return signature
  }
  return null
}
