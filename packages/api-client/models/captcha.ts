export type CaptchaScene = 'friendLink' | 'guestComment'

export interface CaptchaPublicConfig {
  provider: 'turnstile'
  siteKey: string
  scenes: CaptchaScene[]
}

export interface CaptchaRequestOptions {
  captchaToken?: string
}

export const CAPTCHA_TOKEN_HEADER = 'x-captcha-token'

export const captchaHeaders = (options?: CaptchaRequestOptions) =>
  options?.captchaToken
    ? { headers: { [CAPTCHA_TOKEN_HEADER]: options.captchaToken } }
    : {}
