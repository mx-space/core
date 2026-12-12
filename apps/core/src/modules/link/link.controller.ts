import { Body, Get, HttpCode, Param, Patch, Post, Query } from '@nestjs/common'
import { hours, Throttle } from '@nestjs/throttler'

import { ApiController } from '~/common/decorators/api-controller.decorator'
import { Auth } from '~/common/decorators/auth.decorator'
import { HTTPDecorators } from '~/common/decorators/http.decorator'
import { IpLocation, type IpRecord } from '~/common/decorators/ip.decorator'
import { HasAdminAccess } from '~/common/decorators/role.decorator'
import { AppErrorCode, createAppException } from '~/common/errors'
import { OK_DATA, withMeta } from '~/common/response/envelope.types'
import { MetaObjectBuilder } from '~/common/response/meta-builder'
import { type EntityIdDto, EntityIdSchema } from '~/shared/dto/id.dto'
import { BasePgCrudFactory } from '~/transformers/crud-factor.pg.transformer'
import { scheduleManager } from '~/utils/schedule.util'

import { LinkRepository } from './link.repository'
import {
  type AuditReasonDto,
  AuditReasonSchema,
  type LinkDto,
  type LinkPagerDto,
  LinkPagerSchema,
  LinkWithAuthorSchema,
} from './link.schema'
import { LinkService } from './link.service'
import { LinkState } from './link.types'
import { LinkApplyGuardService } from './link-apply-guard.service'

const paths = ['links', 'friends']

@ApiController(paths)
export class LinkControllerCrud extends BasePgCrudFactory({
  repository: LinkRepository,
}) {
  @Get('/')
  async gets(
    @Query({ schema: LinkPagerSchema }) pager: LinkPagerDto,
    @HasAdminAccess() hasAdminAccess: boolean,
  ) {
    const { size = 10, page = 1, state } = pager
    const result = await this.repository.list(page, size, {
      state: state !== undefined ? (Number(state) as LinkState) : undefined,
    })
    if (!hasAdminAccess) {
      result.data = result.data.map((row) => ({ ...row, email: null }))
    }
    return withMeta(
      result.data,
      new MetaObjectBuilder().pagination(result.pagination).build(),
    )
  }

  @Get('/all')
  async getAll(@HasAdminAccess() hasAdminAccess: boolean) {
    const rows = await this.repository.findAvailable()
    const data = hasAdminAccess
      ? rows
      : rows.map((row) => ({ ...row, email: null }))
    return data
  }
}

@ApiController(paths)
export class LinkController {
  constructor(
    private readonly linkService: LinkService,
    private readonly linkApplyGuard: LinkApplyGuardService,
  ) {}

  @Get('/audit')
  async canApplyLink() {
    const [can, turnstileSiteKey] = await Promise.all([
      this.linkService.canApplyLink(),
      this.linkApplyGuard.getTurnstileSiteKey(),
    ])
    return { can, turnstileSiteKey }
  }

  @Get('/state')
  @Auth()
  getLinkCount() {
    return this.linkService.getCount()
  }

  @Post('/audit')
  @Throttle({ default: { limit: 3, ttl: hours(1) } })
  @HTTPDecorators.Idempotence({
    expired: 20,
    errorMessage: 'Oh, you have already submitted this friend link',
  })
  async applyForLink(
    @Body({ schema: LinkWithAuthorSchema }) body: LinkDto,
    @IpLocation() { ip }: IpRecord,
  ) {
    if (!(await this.linkService.canApplyLink())) {
      throw createAppException(AppErrorCode.LINK_APPLY_DISABLED)
    }
    await this.linkApplyGuard.assertRequestAllowed(ip, body.turnstileToken)
    await this.linkService.applyForLink(body as any)
    if (await this.linkApplyGuard.claimOwnerNotification()) {
      scheduleManager.schedule(async () => {
        await this.linkService.sendToOwner(body.author, body as any)
      })
    }
    return OK_DATA
  }

  @Patch('/audit/:id')
  @Auth()
  async approveLink(@Param('id') id: string) {
    const { link, convertedAvatar } = await this.linkService.approveLink(id)
    scheduleManager.schedule(async () => {
      if (link.email) {
        await this.linkService.sendToCandidate(link)
      }
    })
    return { link, convertedAvatar }
  }

  @Post('/audit/reason/:id')
  @Auth()
  @HttpCode(200)
  async sendReasonByEmail(
    @Param({ schema: EntityIdSchema }) params: EntityIdDto,
    @Body({ schema: AuditReasonSchema }) body: AuditReasonDto,
  ) {
    const { id } = params
    const { reason, state } = body
    await this.linkService.sendAuditResultByEmail(id, reason, state)
    return OK_DATA
  }

  @Auth()
  @Get('/health')
  checkHealth() {
    return this.linkService.checkLinkHealth()
  }

  @Post('/avatar/migrate')
  @HttpCode(200)
  @Auth()
  migrateExternalAvatars() {
    return this.linkService.migrateExternalAvatarsForPassedLinks()
  }
}
