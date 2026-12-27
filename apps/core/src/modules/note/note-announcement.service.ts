import { Injectable, Logger } from '@nestjs/common'
import { Interval } from '@nestjs/schedule'

import { BusinessEvents, EventScope } from '~/constants/business-event.constant'
import { EventBusEvents } from '~/constants/event-bus.constant'
import { EventManagerService } from '~/processors/helper/helper.event.service'

import { NoteRepository } from './note.repository'

const BATCH_SIZE = 50

/**
 * Announces scheduled notes once their public time arrives. A note published
 * with a future `publicAt` is not announced at publish time, so readers,
 * webhooks, push and email subscribers hear about it here instead.
 */
@Injectable()
export class NoteAnnouncementService {
  private readonly logger = new Logger(NoteAnnouncementService.name)
  private running = false

  constructor(
    private readonly noteRepository: NoteRepository,
    private readonly eventManager: EventManagerService,
  ) {}

  @Interval(60_000)
  async announceDue() {
    if (this.running) return
    this.running = true
    try {
      const ids = await this.noteRepository.claimDueAnnouncements(BATCH_SIZE)
      if (!ids.length) return
      this.logger.log(`Announcing ${ids.length} scheduled note(s)`)
      await this.eventManager.emit(EventBusEvents.CleanAggregateCache, null, {
        scope: EventScope.TO_SYSTEM,
      })
      for (const id of ids) {
        await this.eventManager.emit(
          BusinessEvents.NOTE_CREATE,
          { id },
          { scope: EventScope.TO_SYSTEM_VISITOR },
        )
      }
    } catch (error) {
      this.logger.error(
        `Scheduled note announcement failed: ${(error as Error).message}`,
      )
    } finally {
      this.running = false
    }
  }
}
