import { Injectable } from '@nestjs/common'
import { fetch, type Response } from 'undici'

import {
  BrowserRunQueueTimeoutError,
  BrowserRunRequestError,
  BrowserRunService,
  BrowserRunTimeoutError,
  Semaphore,
} from '~/processors/browser-run'
import { publicHttpDispatcher } from '~/utils/ssrf.util'
import { assertHostnameSafe, parseAndValidateUrl } from '~/utils/url-guard'

const HTTP_TIMEOUT_MS = 10_000
const BROWSER_RUN_TIMEOUT_MS = 15_000
const HTTP_CONCURRENCY = 8
const BROWSER_RUN_CONCURRENCY = 2
const BROWSER_RUN_NAVIGATION_FAILED_STATUS = 422
const MAX_REDIRECTS = 5
const HEAD_SCAN_BYTES = 8 * 1024
const CHALLENGE_SIGNATURES = [
  'just a moment',
  'verify you are human',
  'attention required',
  'pardon our interruption',
] as const
const USER_AGENT =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36'

export interface LinkHealthResult {
  status: number | 'ERROR'
  message?: string
  finalUrl?: string
}

interface HttpProbe {
  status: number
  finalUrl: string
  head: string
  challenged: boolean
}

@Injectable()
export class LinkHealthService {
  private readonly browserRunSlots = new Semaphore(BROWSER_RUN_CONCURRENCY)

  constructor(private readonly browserRun: BrowserRunService) {}

  async checkAll(
    links: { id: string; url: string }[],
  ): Promise<Record<string, LinkHealthResult & { id: string }>> {
    const results: Record<string, LinkHealthResult & { id: string }> = {}
    let cursor = 0
    const worker = async () => {
      while (cursor < links.length) {
        const { id, url } = links[cursor++]
        results[id] = { id, ...(await this.check(url)) }
      }
    }
    await Promise.all(
      Array.from({ length: Math.min(HTTP_CONCURRENCY, links.length) }, worker),
    )
    return results
  }

  async check(rawUrl: string): Promise<LinkHealthResult> {
    let url: URL
    try {
      url = parseAndValidateUrl(rawUrl)
      await assertHostnameSafe(url.hostname)
    } catch (error) {
      return { status: 'ERROR', message: (error as Error).message }
    }

    let httpFailure: LinkHealthResult
    try {
      const probe = await probeHttp(url)
      if (isAlive(probe.status) || probe.challenged) {
        return { status: probe.status, finalUrl: probe.finalUrl }
      }
      httpFailure = {
        status: probe.status,
        message: `HTTP ${probe.status}`,
        finalUrl: probe.finalUrl,
      }
    } catch (error) {
      httpFailure = { status: 'ERROR', message: describeNetworkError(error) }
    }

    if (!(await this.browserRun.isConfigured())) return httpFailure

    const release = await this.browserRunSlots.acquire(
      new AbortController().signal,
    )
    try {
      const snapshot = await this.browserRun.snapshot(url.toString(), {
        timeoutMs: BROWSER_RUN_TIMEOUT_MS,
      })
      if (snapshot.status === null) return httpFailure
      if (
        isAlive(snapshot.status) ||
        hasChallenge(`${snapshot.title}\n${snapshot.html}`)
      ) {
        return {
          status: snapshot.status,
          ...(snapshot.finalUrl ? { finalUrl: snapshot.finalUrl } : {}),
        }
      }
      return { status: snapshot.status, message: `HTTP ${snapshot.status}` }
    } catch (error) {
      if (
        error instanceof BrowserRunRequestError &&
        error.httpStatus === BROWSER_RUN_NAVIGATION_FAILED_STATUS
      ) {
        return {
          ...httpFailure,
          message: `${httpFailure.message}; Browser Run could not load the page: ${error.detail || error.code}`,
        }
      }
      return {
        ...httpFailure,
        message: `${httpFailure.message}; Browser Run unavailable: ${describeBrowserRunError(error)}`,
      }
    } finally {
      release()
    }
  }
}

async function probeHttp(start: URL): Promise<HttpProbe> {
  const ac = new AbortController()
  const timer = setTimeout(() => ac.abort(), HTTP_TIMEOUT_MS)
  try {
    let current = start
    for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
      const res = await fetch(current, {
        dispatcher: publicHttpDispatcher,
        method: 'GET',
        redirect: 'manual',
        signal: ac.signal,
        headers: {
          'User-Agent': USER_AGENT,
          Accept: 'text/html,application/xhtml+xml;q=0.9,*/*;q=0.8',
        },
      })
      const location = res.headers.get('location')
      if (res.status >= 300 && res.status < 400 && location) {
        await res.body?.cancel().catch(() => undefined)
        current = parseAndValidateUrl(new URL(location, current).toString())
        continue
      }
      const head = await readHead(res.body)
      return {
        status: res.status,
        finalUrl: current.toString(),
        head,
        challenged:
          res.headers.get('cf-mitigated')?.toLowerCase() === 'challenge' ||
          hasChallenge(head),
      }
    }
    throw new Error(`Too many redirects (>${MAX_REDIRECTS})`)
  } catch (error) {
    if (ac.signal.aborted)
      throw new Error(`Timed out after ${HTTP_TIMEOUT_MS}ms`, { cause: error })
    throw error
  } finally {
    clearTimeout(timer)
    ac.abort()
  }
}

async function readHead(body: Response['body']): Promise<string> {
  if (!body) return ''
  const reader = body.getReader()
  const decoder = new TextDecoder()
  let text = ''
  try {
    while (text.length < HEAD_SCAN_BYTES) {
      const { value, done } = await reader.read()
      if (done) break
      text += decoder.decode(value, { stream: true })
    }
  } finally {
    await reader.cancel().catch(() => undefined)
  }
  return text.slice(0, HEAD_SCAN_BYTES)
}

function isAlive(status: number): boolean {
  return status >= 200 && status < 400
}

function hasChallenge(text: string): boolean {
  const lower = text.slice(0, HEAD_SCAN_BYTES).toLowerCase()
  return CHALLENGE_SIGNATURES.some((signature) => lower.includes(signature))
}

function describeNetworkError(error: unknown): string {
  const err = error as Error & { cause?: { code?: unknown; message?: unknown } }
  const cause = err?.cause
  const detail =
    typeof cause?.code === 'string'
      ? cause.code
      : typeof cause?.message === 'string'
        ? cause.message
        : ''
  return detail ? `${err.message} (${detail})` : err.message
}

function describeBrowserRunError(error: unknown): string {
  if (error instanceof BrowserRunQueueTimeoutError) return 'queue timeout'
  if (error instanceof BrowserRunTimeoutError) return 'timeout'
  if (error instanceof BrowserRunRequestError)
    return error.code ?? `HTTP ${error.httpStatus}`
  return (error as Error)?.name || 'unknown'
}
