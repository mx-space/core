import type { CanActivate, ExecutionContext } from '@nestjs/common'
import { Injectable } from '@nestjs/common'
import { Reflector } from '@nestjs/core'

import { AppErrorCode, createAppException } from '~/common/errors'
import {
  getNestExecutionContextRequest,
  isHttpExecutionContext,
} from '~/transformers/get-req.transformer'
import { getIp } from '~/utils/ip.util'

import { ConfigsService } from '../configs/configs.service'
import {
  CAPTCHA_SCENE_METADATA,
  CAPTCHA_TOKEN_HEADER,
  type CaptchaScene,
} from './captcha.constants'
import { toCaptchaPublicConfig, verifyTurnstileToken } from './captcha.util'

@Injectable()
export class CaptchaGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly configsService: ConfigsService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    if (!isHttpExecutionContext(context)) return true

    const scene = this.reflector.get<CaptchaScene | undefined>(
      CAPTCHA_SCENE_METADATA,
      context.getHandler(),
    )
    if (!scene) return true

    const request = getNestExecutionContextRequest(context)
    if (request.hasAdminAccess) return true

    const options = await this.configsService.get('captchaOptions')
    const config = toCaptchaPublicConfig(options)
    if (!config?.scenes.includes(scene)) return true

    const header = request.headers[CAPTCHA_TOKEN_HEADER]
    const token = Array.isArray(header) ? header[0] : header
    if (!token) {
      throw createAppException(AppErrorCode.CAPTCHA_REQUIRED, {
        provider: config.provider,
        siteKey: config.siteKey,
      })
    }

    if (!(await verifyTurnstileToken(options.secretKey, token, getIp(request)))) {
      throw createAppException(AppErrorCode.CAPTCHA_FAILED)
    }
    return true
  }
}
