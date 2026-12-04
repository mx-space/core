export class BrowserRunNotConfiguredError extends Error {
  constructor() {
    super('Cloudflare Browser Run is not configured (account ID and API token)')
    this.name = 'BrowserRunNotConfiguredError'
  }
}

export class BrowserRunRequestError extends Error {
  constructor(
    readonly httpStatus: number,
    readonly code: string | undefined,
    readonly detail: string,
  ) {
    super(
      `Cloudflare Browser Run request failed: HTTP ${httpStatus}${code ? ` code=${code}` : ''}${detail ? ` ${detail}` : ''}`,
    )
    this.name = 'BrowserRunRequestError'
  }
}

export class BrowserRunTimeoutError extends Error {
  constructor(timeoutMs: number, detail = '') {
    super(`Cloudflare Browser Run timed out after ${timeoutMs}ms${detail}`)
    this.name = 'BrowserRunTimeoutError'
  }
}

export class BrowserRunQueueTimeoutError extends BrowserRunTimeoutError {
  constructor(timeoutMs: number) {
    super(timeoutMs, ' while waiting for a free slot')
    this.name = 'BrowserRunQueueTimeoutError'
  }
}
