import { describe, expect, it } from 'vitest'

import { CAPTCHA_SCENE_METADATA } from '~/modules/captcha/captcha.constants'
import { CommentController } from '~/modules/comment/comment.controller'
import { LinkController } from '~/modules/link/link.controller'

const sceneOf = (handler: unknown) =>
  Reflect.getMetadata(CAPTCHA_SCENE_METADATA, handler as object)

describe('captcha scenes on public routes', () => {
  it('guards friend link applications', () => {
    expect(sceneOf(LinkController.prototype.applyForLink)).toBe('friendLink')
  })

  it('guards guest comments and guest replies', () => {
    expect(sceneOf(CommentController.prototype.guestComment)).toBe(
      'guestComment',
    )
    expect(sceneOf(CommentController.prototype.guestReplyByCid)).toBe(
      'guestComment',
    )
  })

  it('leaves signed-in reader and owner routes unguarded', () => {
    expect(sceneOf(CommentController.prototype.readerComment)).toBeUndefined()
    expect(
      sceneOf(CommentController.prototype.readerReplyByCid),
    ).toBeUndefined()
    expect(sceneOf(CommentController.prototype.replyByCid)).toBeUndefined()
  })
})
