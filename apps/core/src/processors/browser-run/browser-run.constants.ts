export const BROWSER_RUN_API_BASE =
  'https://api.cloudflare.com/client/v4/accounts'

export const BROWSER_RUN_MAX_CONCURRENT = 2

export const BROWSER_RUN_MAX_GOTO_TIMEOUT_MS = 60_000

export const BROWSER_RUN_USER_AGENT =
  'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 ' +
  '(KHTML, like Gecko) Chrome/138.0.0.0 Safari/537.36'

export const BROWSER_RUN_ACCEPT_LANGUAGE = 'zh-CN,zh;q=0.9,en-US;q=0.8,en;q=0.7'

export const BROWSER_RUN_VIEWPORT = { width: 1280, height: 720 } as const

export const BROWSER_RUN_SCREENSHOT_QUALITY = 90
