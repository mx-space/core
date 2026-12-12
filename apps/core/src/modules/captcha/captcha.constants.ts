export const CAPTCHA_TOKEN_HEADER = 'x-captcha-token'

export const CAPTCHA_SCENES = ['friendLink', 'guestComment'] as const

export type CaptchaScene = (typeof CAPTCHA_SCENES)[number]

export const CAPTCHA_SCENE_METADATA = 'captcha:scene'

export interface CaptchaPublicConfig {
  provider: 'turnstile'
  siteKey: string
  scenes: CaptchaScene[]
}
