import { Logger } from '@nestjs/common'

import type { IConfig } from '../configs/configs.interface'
import { CAPTCHA_SCENES, type CaptchaPublicConfig } from './captcha.constants'

const TURNSTILE_VERIFY_URL =
  'https://challenges.cloudflare.com/turnstile/v0/siteverify'
const VERIFY_TIMEOUT_MS = 10_000

const logger = new Logger('Captcha')

export function toCaptchaPublicConfig(
  options: Partial<IConfig['captchaOptions']> | undefined,
): CaptchaPublicConfig | null {
  if (!options?.enable || !options.siteKey || !options.secretKey) return null
  const active = CAPTCHA_SCENES.filter((scene) => options.scenes?.[scene])
  if (active.length === 0) return null
  return { provider: 'turnstile', siteKey: options.siteKey, scenes: active }
}

export async function verifyTurnstileToken(
  secret: string,
  token: string,
  ip: string,
): Promise<boolean> {
  try {
    const res = await fetch(TURNSTILE_VERIFY_URL, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ secret, response: token, remoteip: ip }),
      signal: AbortSignal.timeout(VERIFY_TIMEOUT_MS),
    })
    const result = (await res.json()) as {
      success?: boolean
      'error-codes'?: string[]
    }
    if (result.success === true) return true
    logger.warn(
      `Turnstile rejected a token: ${(result['error-codes'] ?? []).join(', ') || 'no error code'}`,
    )
    return false
  } catch (error) {
    logger.warn(`Turnstile verification failed: ${(error as Error).message}`)
    return false
  }
}
