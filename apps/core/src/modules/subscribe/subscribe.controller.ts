import { Body, Delete, Get, Post, Query } from '@nestjs/common'
import { Throttle } from '@nestjs/throttler'
import { z } from 'zod'

import { ApiController } from '~/common/decorators/api-controller.decorator'
import { Auth } from '~/common/decorators/auth.decorator'
import { HTTPDecorators } from '~/common/decorators/http.decorator'
import { AppErrorCode, createAppException } from '~/common/errors'
import { withMeta } from '~/common/response/envelope.types'
import { MetaObjectBuilder } from '~/common/response/meta-builder'

import { SubscribeTypeToBitMap } from './subscribe.constant'
import {
  type BatchUnsubscribeDto,
  BatchUnsubscribeSchema,
  type CancelSubscribeDto,
  CancelSubscribeSchema,
  type SubscribeDto,
  type SubscribeListQueryDto,
  SubscribeListQuerySchema,
  SubscribeSchema,
} from './subscribe.schema'
import { SubscribeService } from './subscribe.service'

@ApiController('subscribe')
export class SubscribeController {
  constructor(private readonly service: SubscribeService) {}

  @Get('/status')
  async checkStatus() {
    const allowTypes = ['note_c', 'post_c']
    const enable = await this.service.checkEnable()
    return {
      enable,
      bitMap: SubscribeTypeToBitMap,
      allowBits: allowTypes.map((t) => SubscribeTypeToBitMap[t]),
      allowTypes,
    }
  }

  @Get('/')
  @Auth()
  async list(
    @Query({ schema: SubscribeListQuerySchema }) query: SubscribeListQueryDto,
  ) {
    const { page = 1, size = 10, search } = query
    const result = await this.service.list(page, size, search)
    return withMeta(
      result.data,
      new MetaObjectBuilder().pagination(result.pagination).build(),
    )
  }

  @Get('/confirm')
  @HTTPDecorators.RawResponse
  async confirm(
    @Query({
      schema: z.object({ email: z.email(), token: z.string().max(256) }),
    })
    query: {
      email: string
      token: string
    },
  ) {
    await this.service.confirm(query.email, query.token)
    return 'Subscription confirmed'
  }

  @Post('/')
  @Throttle({ default: { limit: 3, ttl: 60_000 } })
  async subscribe(@Body({ schema: SubscribeSchema }) body: SubscribeDto) {
    if (!(await this.service.checkEnable())) {
      throw createAppException(AppErrorCode.SUBSCRIBE_NOT_ENABLED)
    }
    const { email, types } = body
    let bit = 0
    for (const type of types) {
      bit |= this.service.subscribeTypeToBit(type as any)
    }

    if (bit === 0) {
      throw createAppException(AppErrorCode.SUBSCRIBE_TYPE_EMPTY)
    }
    await this.service.subscribe(email, bit)
  }

  @Get('/unsubscribe')
  @HTTPDecorators.RawResponse
  async unsubscribe(
    @Query({ schema: CancelSubscribeSchema }) query: CancelSubscribeDto,
  ) {
    const { email, cancelToken } = query

    const result = await this.service.unsubscribe(email, cancelToken)
    if (result) {
      return 'Unsubscribed successfully'
    }
    return 'An error occurred'
  }

  @Delete('/unsubscribe/batch')
  @Auth()
  async unsubscribeBatch(
    @Body({ schema: BatchUnsubscribeSchema }) body: BatchUnsubscribeDto,
  ) {
    const { emails, all, search } = body
    const deletedCount = await this.service.unsubscribeBatch(
      emails,
      all,
      search,
    )
    return { deletedCount }
  }
}
