import { forwardRef, Module } from '@nestjs/common'

import { GatewayModule } from '~/processors/gateway/gateway.module'

import { AiModule } from '../ai/ai.module'
import { FileModule } from '../file/file.module'
import { LinkController, LinkControllerCrud } from './link.controller'
import { LinkRepository } from './link.repository'
import { LinkService } from './link.service'
import { LinkApplyGuardService } from './link-apply-guard.service'
import { LinkAvatarService } from './link-avatar.service'
import { LinkHealthService } from './link-health.service'

@Module({
  controllers: [LinkController, LinkControllerCrud],
  providers: [
    LinkService,
    LinkApplyGuardService,
    LinkAvatarService,
    LinkHealthService,
    LinkRepository,
  ],
  exports: [LinkService, LinkRepository],
  imports: [GatewayModule, FileModule, forwardRef(() => AiModule)],
})
export class LinkModule {}
