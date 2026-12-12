import { applyDecorators, SetMetadata, UseGuards } from '@nestjs/common'

import { CAPTCHA_SCENE_METADATA, type CaptchaScene } from './captcha.constants'
import { CaptchaGuard } from './captcha.guard'

export const Captcha = (scene: CaptchaScene) =>
  applyDecorators(
    SetMetadata(CAPTCHA_SCENE_METADATA, scene),
    UseGuards(CaptchaGuard),
  )
