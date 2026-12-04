import { Injectable } from '@nestjs/common'

import { ConfigsService } from '~/modules/configs/configs.service'

import {
  BROWSER_RUN_ACCEPT_LANGUAGE,
  BROWSER_RUN_API_BASE,
  BROWSER_RUN_MAX_CONCURRENT,
  BROWSER_RUN_MAX_GOTO_TIMEOUT_MS,
  BROWSER_RUN_SCREENSHOT_QUALITY,
  BROWSER_RUN_USER_AGENT,
  BROWSER_RUN_VIEWPORT,
} from './browser-run.constants'
import {
  BrowserRunNotConfiguredError,
  BrowserRunQueueTimeoutError,
  BrowserRunRequestError,
  BrowserRunTimeoutError,
} from './browser-run.errors'
import { Semaphore } from './semaphore'

export interface BrowserRunSnapshotOptions {
  timeoutMs: number
  signal?: AbortSignal
  screenshot?: boolean
}

export interface BrowserRunSnapshot {
  html: string
  status: number | null
  title: string
  finalUrl?: string
  screenshot?: Buffer
}

interface Credentials {
  accountId: string
  apiToken: string
}

interface SnapshotMeta {
  status?: unknown
  title?: unknown
  finalUrl?: unknown
}

interface SnapshotResponseBody {
  success?: boolean
  errors?: Array<{ code?: unknown; message?: unknown }>
  result?: { content?: unknown; screenshot?: unknown; meta?: SnapshotMeta }
  meta?: SnapshotMeta
}

@Injectable()
export class BrowserRunService {
  private readonly semaphore = new Semaphore(BROWSER_RUN_MAX_CONCURRENT)

  constructor(private readonly configsService: ConfigsService) {}

  async isConfigured(): Promise<boolean> {
    return (await this.getCredentials()) !== null
  }

  async snapshot(
    url: string,
    opts: BrowserRunSnapshotOptions,
  ): Promise<BrowserRunSnapshot> {
    const credentials = await this.getCredentials()
    if (!credentials) throw new BrowserRunNotConfiguredError()

    const deadline = Date.now() + opts.timeoutMs
    const ac = new AbortController()
    const timer = setTimeout(
      () => ac.abort(new BrowserRunTimeoutError(opts.timeoutMs)),
      opts.timeoutMs,
    )
    const onCallerAbort = () => ac.abort(opts.signal?.reason)
    if (opts.signal?.aborted) onCallerAbort()
    else opts.signal?.addEventListener('abort', onCallerAbort, { once: true })

    let release: (() => void) | undefined
    try {
      try {
        release = await this.semaphore.acquire(ac.signal)
      } catch (error) {
        if (ac.signal.reason instanceof BrowserRunTimeoutError)
          throw new BrowserRunQueueTimeoutError(opts.timeoutMs)
        throw error
      }
      for (let attempt = 0; ; attempt++) {
        const response = await this.post(credentials, url, opts, deadline, ac)
        if (response.status === 429 && attempt === 0) {
          const waitMs = parseRetryAfterMs(response.headers.get('retry-after'))
          if (waitMs !== null && Date.now() + waitMs < deadline) {
            await sleep(waitMs, ac.signal)
            continue
          }
        }
        return await parseSnapshotResponse(response, opts.screenshot === true)
      }
    } catch (error) {
      if (error instanceof BrowserRunQueueTimeoutError) throw error
      if (ac.signal.aborted && ac.signal.reason instanceof Error)
        throw ac.signal.reason
      throw error
    } finally {
      release?.()
      clearTimeout(timer)
      opts.signal?.removeEventListener('abort', onCallerAbort)
    }
  }

  private async post(
    credentials: Credentials,
    url: string,
    opts: BrowserRunSnapshotOptions,
    deadline: number,
    ac: AbortController,
  ): Promise<Response> {
    const gotoTimeout = Math.max(
      1_000,
      Math.min(deadline - Date.now(), BROWSER_RUN_MAX_GOTO_TIMEOUT_MS),
    )
    const body: Record<string, unknown> = {
      url,
      userAgent: BROWSER_RUN_USER_AGENT,
      setExtraHTTPHeaders: { 'Accept-Language': BROWSER_RUN_ACCEPT_LANGUAGE },
      gotoOptions: { waitUntil: 'networkidle2', timeout: gotoTimeout },
      viewport: { ...BROWSER_RUN_VIEWPORT },
      formats: opts.screenshot
        ? ['content', 'screenshot']
        : ['content', 'links'],
    }
    if (opts.screenshot) {
      body.screenshotOptions = {
        type: 'jpeg',
        quality: BROWSER_RUN_SCREENSHOT_QUALITY,
      }
    }
    return fetch(
      `${BROWSER_RUN_API_BASE}/${encodeURIComponent(credentials.accountId)}/browser-run/snapshot`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${credentials.apiToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(body),
        signal: ac.signal,
      },
    )
  }

  private async getCredentials(): Promise<Credentials | null> {
    const config = await this.configsService.get('thirdPartyServiceIntegration')
    const accountId = config.browserRun?.accountId?.trim()
    const apiToken = config.browserRun?.apiToken?.trim()
    if (!accountId || !apiToken) return null
    return { accountId, apiToken }
  }
}

async function parseSnapshotResponse(
  response: Response,
  withScreenshot: boolean,
): Promise<BrowserRunSnapshot> {
  let body: SnapshotResponseBody | undefined
  try {
    body = (await response.json()) as SnapshotResponseBody
  } catch {
    body = undefined
  }
  if (!response.ok || !body || body.success === false) {
    const first = body?.errors?.[0]
    throw new BrowserRunRequestError(
      response.status,
      first?.code === undefined ? undefined : String(first.code),
      typeof first?.message === 'string' ? first.message.slice(0, 200) : '',
    )
  }
  const meta = body.meta ?? body.result?.meta
  const html =
    typeof body.result?.content === 'string' ? body.result.content : ''
  const snapshot: BrowserRunSnapshot = {
    html,
    status: typeof meta?.status === 'number' ? meta.status : null,
    title: typeof meta?.title === 'string' ? meta.title : '',
  }
  if (typeof meta?.finalUrl === 'string') snapshot.finalUrl = meta.finalUrl
  if (withScreenshot && typeof body.result?.screenshot === 'string') {
    snapshot.screenshot = Buffer.from(body.result.screenshot, 'base64')
  }
  return snapshot
}

function parseRetryAfterMs(raw: string | null): number | null {
  if (raw === null) return null
  const seconds = Number(raw)
  if (Number.isFinite(seconds) && seconds >= 0) return seconds * 1000
  const date = Date.parse(raw)
  if (Number.isNaN(date)) return null
  return Math.max(0, date - Date.now())
}

function sleep(ms: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal.aborted) {
      reject(signal.reason)
      return
    }
    const timer = setTimeout(() => {
      signal.removeEventListener('abort', onAbort)
      resolve()
    }, ms)
    const onAbort = () => {
      clearTimeout(timer)
      reject(signal.reason)
    }
    signal.addEventListener('abort', onAbort, { once: true })
  })
}
