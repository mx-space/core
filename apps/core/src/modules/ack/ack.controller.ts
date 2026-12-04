import { Body, HttpCode, Post, Res } from '@nestjs/common'
import type { NodeResponse } from '@nestjs/platform-node'

import { ApiController } from '~/common/decorators/api-controller.decorator'
import { HTTPDecorators } from '~/common/decorators/http.decorator'
import { AppErrorCode, createAppException } from '~/common/errors'
import { BusinessEvents } from '~/constants/business-event.constant'
import { WebEventsGateway } from '~/processors/gateway/web/events.gateway'
import { CountingService } from '~/processors/helper/helper.counting.service'

import {
  type AckDto,
  AckEventType,
  AckReadPayloadSchema,
  AckSchema,
} from './ack.schema'

@ApiController('ack')
export class AckController {
  constructor(
    private readonly countingService: CountingService,
    private readonly webGateway: WebEventsGateway,
  ) {}

  @Post('/')
  @HttpCode(200)
  @HTTPDecorators.RawResponse
  async ack(
    @Body({ schema: AckSchema }) body: AckDto,
    @Res() res: NodeResponse,
  ) {
    const { type, payload } = body

    switch (type) {
      case AckEventType.READ: {
        const result = AckReadPayloadSchema.safeParse(payload)
        if (!result.success) {
          const errorMessages = result.error.issues.map((err) => {
            const path = err.path.join('.')
            return path ? `${path}: ${err.message}` : err.message
          })
          throw createAppException(AppErrorCode.ACK_INVALID_PAYLOAD, {
            message: errorMessages.join('; '),
          })
        }

        const { id, type: articleType } = result.data
        const doc = await this.countingService.updateReadCount(articleType, id)

        if (doc) {
          this.webGateway.broadcast(BusinessEvents.ARTICLE_READ_COUNT_UPDATE, {
            count: doc.readCount,
            id,
            type: articleType,
          })
        }

        return res.send()
      }
    }
  }
}
