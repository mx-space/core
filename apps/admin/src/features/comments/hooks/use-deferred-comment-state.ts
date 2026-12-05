import { useQueryClient } from '@tanstack/react-query'
import { useCallback } from 'react'
import { toast } from 'sonner'

import type { SelectAllScope } from '~/api/comments'
import { batchUpdateCommentState, updateCommentState } from '~/api/comments'
import { useI18n } from '~/i18n'
import type { TranslationKey } from '~/i18n/types'
import { CommentState } from '~/models/comment'
import { toastUndo } from '~/ui/feedback/toast-undo'

import { commentsQueryKey } from '../constants'
import { addPendingCommentState } from './pending-comment-states'

export interface CommentStateChange {
  count: number
  ids: string[]
  onUndo?: () => void
  scope?: SelectAllScope
  state: CommentState
}

const SINGLE_MESSAGE: Record<CommentState, TranslationKey> = {
  [CommentState.Unread]: 'comments.toast.markedUnread',
  [CommentState.Read]: 'comments.toast.markedRead',
  [CommentState.Junk]: 'comments.toast.markedJunk',
}

const BATCH_MESSAGE: Record<CommentState, TranslationKey> = {
  [CommentState.Unread]: 'comments.toast.markedUnreadCount',
  [CommentState.Read]: 'comments.toast.markedReadCount',
  [CommentState.Junk]: 'comments.toast.markedJunkCount',
}

function sendStateChange(change: CommentStateChange) {
  if (change.scope) {
    return batchUpdateCommentState({ ...change.scope, state: change.state })
  }
  if (change.ids.length === 1) {
    return updateCommentState(change.ids[0], change.state)
  }
  return batchUpdateCommentState({ ids: change.ids, state: change.state })
}

export function useDeferredCommentState() {
  const { format, t } = useI18n()
  const queryClient = useQueryClient()

  return useCallback(
    (change: CommentStateChange) => {
      if (change.count === 0) return
      const release = addPendingCommentState(queryClient, {
        ids: new Set(change.ids),
        state: change.state,
      })
      const message =
        change.count === 1
          ? t(SINGLE_MESSAGE[change.state])
          : t(BATCH_MESSAGE[change.state], {
              count: format.number(change.count),
            })

      toastUndo({
        commit: async () => {
          try {
            await sendStateChange(change)
            await queryClient.invalidateQueries({ queryKey: commentsQueryKey })
          } catch (error) {
            toast.error(
              error instanceof Error ? error.message : t('common.error'),
            )
          } finally {
            release()
          }
        },
        message,
        onUndo: () => {
          release()
          change.onUndo?.()
        },
        undoLabel: t('common.undo'),
      })
    },
    [format, queryClient, t],
  )
}
