import { Test } from '@nestjs/testing'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { AuthGuard } from '~/common/guards/auth.guard'
import { AuthService } from '~/modules/auth/auth.service'
import { CommentController } from '~/modules/comment/comment.controller'
import { CommentLifecycleService } from '~/modules/comment/comment.lifecycle.service'
import {
  BatchCommentDeleteSchema,
  BatchCommentStateSchema,
} from '~/modules/comment/comment.schema'
import { CommentService } from '~/modules/comment/comment.service'
import { ConfigsService } from '~/modules/configs/configs.service'
import { EntitlementService } from '~/modules/membership/entitlement.service'
import { ReaderService } from '~/modules/reader/reader.service'
import { EventManagerService } from '~/processors/helper/helper.event.service'

describe('CommentController select-all batch honours every list filter', () => {
  let controller: CommentController
  const mockService = {
    getComments: vi.fn(),
    findByFilter: vi.fn(),
    updateStateByFilter: vi.fn(),
    cascadeFilesForCommentsIfSpam: vi.fn(),
    softDeleteComment: vi.fn(),
  }

  beforeEach(async () => {
    vi.clearAllMocks()
    mockService.findByFilter.mockResolvedValue([{ id: '11' }, { id: '12' }])

    const module = await Test.createTestingModule({
      controllers: [CommentController],
      providers: [
        { provide: CommentService, useValue: mockService },
        {
          provide: AuthGuard,
          useValue: { canActivate: vi.fn().mockResolvedValue(true) },
        },
        { provide: AuthService, useValue: { getSessionUser: vi.fn() } },
        {
          provide: CommentLifecycleService,
          useValue: {
            afterCreateComment: vi.fn(),
            afterReplyComment: vi.fn(),
          },
        },
        { provide: EventManagerService, useValue: { emit: vi.fn() } },
        {
          provide: ConfigsService,
          useValue: {
            get: vi.fn().mockResolvedValue({
              disableComment: false,
              allowGuestComment: true,
            }),
          },
        },
        {
          provide: ReaderService,
          useValue: { findReaderInIds: vi.fn().mockResolvedValue([]) },
        },
        {
          provide: EntitlementService,
          useValue: {
            getActiveMemberIds: vi.fn().mockResolvedValue(new Set()),
          },
        },
      ],
    }).compile()

    controller = module.get(CommentController)
  })

  it('marks only the awaiting tab of one author when select-all spans the tab', async () => {
    const body = BatchCommentStateSchema.parse({
      all: true,
      state: 1,
      tab: 'awaiting',
      author: 'reader@example.com',
      search: 'hello',
    })
    await controller.batchUpdateState(body)

    const expected = {
      tab: 'awaiting',
      author: 'reader@example.com',
      search: 'hello',
    }
    expect(mockService.findByFilter).toHaveBeenCalledWith(expected)
    expect(mockService.updateStateByFilter).toHaveBeenCalledWith(expected, 1)
  })

  it('deletes only the filtered author when select-all spans an author filter', async () => {
    const body = BatchCommentDeleteSchema.parse({
      all: true,
      tab: 'junk',
      author: '203.0.113.9',
    })
    await controller.batchDelete(body)

    expect(mockService.findByFilter).toHaveBeenCalledWith({
      tab: 'junk',
      author: '203.0.113.9',
    })
    expect(mockService.softDeleteComment).toHaveBeenCalledTimes(2)
  })

  it('rejects an unknown tab', () => {
    expect(() =>
      BatchCommentStateSchema.parse({ all: true, state: 1, tab: 'spam' }),
    ).toThrow()
  })
})
