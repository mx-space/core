import { describe, expect, it, vi } from 'vitest'

import { BusinessEvents, EventScope } from '~/constants/business-event.constant'
import { NoteAnnouncementService } from '~/modules/note/note-announcement.service'

const createService = (ids: string[]) => {
  const repository = { claimDueAnnouncements: vi.fn(async () => ids) }
  const eventManager = { emit: vi.fn() }
  const service = new NoteAnnouncementService(
    repository as any,
    eventManager as any,
  )
  return { eventManager, repository, service }
}

describe('NoteAnnouncementService', () => {
  it('announces every scheduled note that has come due', async () => {
    const { eventManager, service } = createService(['note-1', 'note-2'])

    await service.announceDue()

    for (const id of ['note-1', 'note-2']) {
      expect(eventManager.emit).toHaveBeenCalledWith(
        BusinessEvents.NOTE_CREATE,
        { id },
        { scope: EventScope.TO_SYSTEM_VISITOR },
      )
    }
  })

  it('stays quiet when nothing is due', async () => {
    const { eventManager, service } = createService([])

    await service.announceDue()

    expect(eventManager.emit).not.toHaveBeenCalled()
  })
})
