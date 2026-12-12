import { AI_PROMPTS } from '@mx-space/ai/prompts'
import { forwardRef, Inject, Injectable, Logger } from '@nestjs/common'

import { AppErrorCode, createAppException } from '~/common/errors'
import { RedisKeys } from '~/constants/cache.constant'
import { RedisService } from '~/processors/redis/redis.service'
import { getRedisKey } from '~/utils/redis.util'
import { assertPublicHttpUrl } from '~/utils/ssrf.util'

import { AiService } from '../ai/ai.service'
import { ConfigsService } from '../configs/configs.service'
import { LinkRepository } from './link.repository'
import { LinkState } from './link.types'
import { LinkHealthService } from './link-health.service'

const DAILY_APPLICATIONS_PER_IP = 5
const MAX_PENDING_APPLICATIONS = 20
const IP_WINDOW_SECONDS = 24 * 60 * 60
const OWNER_NOTIFY_INTERVAL_SECONDS = 60 * 60
const AI_REVIEW_TIMEOUT_MS = 30_000

export interface LinkApplication {
  url: string
  name: string
  avatar?: string | null
  description?: string | null
  author?: string | null
}

@Injectable()
export class LinkApplyGuardService {
  private readonly logger = new Logger(LinkApplyGuardService.name)

  constructor(
    private readonly configsService: ConfigsService,
    private readonly redisService: RedisService,
    private readonly linkRepository: LinkRepository,
    private readonly linkHealthService: LinkHealthService,
    @Inject(forwardRef(() => AiService))
    private readonly aiService: AiService,
  ) {}

  async assertRequestAllowed(ip: string) {
    const pending = await this.linkRepository.countByState(LinkState.Audit)
    if (pending >= MAX_PENDING_APPLICATIONS) {
      throw createAppException(AppErrorCode.LINK_APPLY_QUEUE_FULL)
    }

    await this.consumeIpQuota(ip)
  }

  async assertSiteAcceptable(application: LinkApplication) {
    if (application.avatar) {
      await assertPublicHttpUrl(application.avatar).catch((error: Error) => {
        throw createAppException(AppErrorCode.LINK_AVATAR_VALIDATION_FAILED, {
          reason: error.message,
        })
      })
    }

    const health = await this.linkHealthService.check(application.url)
    if (health.status === 'ERROR' || health.message !== undefined) {
      throw createAppException(AppErrorCode.LINK_SITE_UNREACHABLE, {
        reason: health.message,
      })
    }

    if (await this.isFlaggedByAI(application)) {
      throw createAppException(AppErrorCode.LINK_APPLY_REJECTED)
    }
  }

  async claimOwnerNotification(): Promise<boolean> {
    const claimed = await this.redisService
      .getClient()
      .set(
        getRedisKey(RedisKeys.LinkApplyOwnerNotify),
        '1',
        'EX',
        OWNER_NOTIFY_INTERVAL_SECONDS,
        'NX',
      )
    return claimed === 'OK'
  }

  private async consumeIpQuota(ip: string) {
    if (!ip) return
    const client = this.redisService.getClient()
    const key = getRedisKey(RedisKeys.LinkApplyIp, ip)
    const count = await client.incr(key)
    if (count === 1) await client.expire(key, IP_WINDOW_SECONDS)
    if (count > DAILY_APPLICATIONS_PER_IP) {
      throw createAppException(AppErrorCode.LINK_APPLY_RATE_LIMITED)
    }
  }

  private async isFlaggedByAI(application: LinkApplication) {
    const { aiReview } = await this.configsService.get('friendLinkOptions')
    if (!aiReview) return false

    const text = [
      'Friend link application',
      `Applicant: ${application.author ?? ''}`,
      `Site name: ${application.name}`,
      `Site URL: ${application.url}`,
      `Site description: ${application.description ?? ''}`,
    ].join('\n')

    try {
      const runtime = await this.aiService.getCommentReviewModel()
      const { output } = await runtime.generateStructured({
        ...AI_PROMPTS.comment.spam(text),
        signal: AbortSignal.timeout(AI_REVIEW_TIMEOUT_MS),
        maxRetries: 0,
      })
      return output.isSpam || output.hasSensitiveContent
    } catch (error) {
      this.logger.warn(
        `AI review of link application failed: ${(error as Error).message}`,
      )
      return false
    }
  }
}
