import { Injectable, Logger } from '@nestjs/common'

import { ConfigsService } from '../configs/configs.service'
import { CAPTCHA_SCENES, type CaptchaPublicConfig } from './captcha.constants'

const TURNSTILE_VERIFY_URL =
  'https://challenges.cloudflare.com/turnstile/v0/siteverify'
const VERIFY_TIMEOUT_MS = 10_000

@Injectable()
export class CaptchaService {
  private readonly logger = new Logger(CaptchaService.name)

  constructor(private readonly configsService: ConfigsService) {}

  async getPublicConfig(): Promise<CaptchaPublicConfig | null> {
    const { enable, siteKey, secretKey, scenes } =
      await this.configsService.get('captchaOptions')
    if (!enable || !siteKey || !secretKey) return null
    const active = CAPTCHA_SCENES.filter((scene) => scenes?.[scene])
    if (active.length === 0) return null
    return { provider: 'turnstile', siteKey, scenes: active }
  }

  async verify(token: string, ip: string): Promise<boolean> {
    const { secretKey } = await this.configsService.get('captchaOptions')
    try {
      const res = await fetch(TURNSTILE_VERIFY_URL, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ secret: secretKey, response: token, remoteip: ip }),
        signal: AbortSignal.timeout(VERIFY_TIMEOUT_MS),
      })
      const result = (await res.json()) as { success?: boolean }
      return result.success === true
    } catch (error) {
      this.logger.warn(
        `Turnstile verification failed: ${(error as Error).message}`,
      )
      return false
    }
  }
}
