import { describe, expect, it, vi } from 'vitest'

import { AppErrorCode } from '~/common/errors'
import { AppException } from '~/common/errors/exception.types'
import { CommentController } from '~/modules/comment/comment.controller'

const createController = (
  comment: { id: string; readerId: string | null | undefined } | null,
) => {
  const commentService = {
    findById: vi.fn().mockResolvedValue(comment),
    editComment: vi.fn().mockResolvedValue(undefined),
  }
  const controller = new CommentController(
    commentService as any,
    {} as any,
    {} as any,
    {} as any,
    {} as any,
  )
  return { controller, commentService }
}

describe('CommentController.editComment ownership guard (INV-13)', () => {
  it('rejects unauthenticated callers trying to edit guest comments even when both readerIds are nullish or empty', async () => {
    for (const commentReaderId of [null, undefined, '']) {
      for (const callerReaderId of [undefined, '', null as unknown as string]) {
        const { controller, commentService } = createController({
          id: '100',
          readerId: commentReaderId,
        })

        let caught: unknown
        try {
          await controller.editComment(
            { id: '100' },
            { text: 'tampered' },
            false,
            callerReaderId,
          )
        } catch (err) {
          caught = err
        }

        expect(caught).toBeInstanceOf(AppException)
        expect((caught as AppException).code).toBe(
          AppErrorCode.COMMENT_FORBIDDEN,
        )
        expect(commentService.editComment).not.toHaveBeenCalled()
      }
    }
  })

  it('rejects a different authenticated reader', async () => {
    const { controller, commentService } = createController({
      id: '100',
      readerId: 'reader-a',
    })

    await expect(
      controller.editComment(
        { id: '100' },
        { text: 'tampered' },
        false,
        'reader-b',
      ),
    ).rejects.toMatchObject({ code: AppErrorCode.COMMENT_FORBIDDEN })
    expect(commentService.editComment).not.toHaveBeenCalled()
  })

  it('allows the owning reader to edit their own comment', async () => {
    const { controller, commentService } = createController({
      id: '100',
      readerId: 'reader-a',
    })

    await controller.editComment(
      { id: '100' },
      { text: 'updated' },
      false,
      'reader-a',
    )
    expect(commentService.editComment).toHaveBeenCalledWith('100', 'updated')
  })

  it('allows an admin to edit any comment including guest comments', async () => {
    const { controller, commentService } = createController({
      id: '100',
      readerId: null,
    })

    await controller.editComment(
      { id: '100' },
      { text: 'moderated' },
      true,
      undefined,
    )
    expect(commentService.editComment).toHaveBeenCalledWith('100', 'moderated')
  })
})
