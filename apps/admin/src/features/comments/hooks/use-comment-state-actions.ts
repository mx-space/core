import { useRef } from 'react'

import type { CommentListScope } from '~/api/comments'
import type { CommentModel, CommentState } from '~/models/comment'
import type { ListSelectionAPI } from '~/ui/list-actions/useListSelection'

import { buildSelectAllScope } from '../utils/batch-scope'
import { stateBelongsToTab } from '../utils/pending-comment-state'
import { useDeferredCommentState } from './use-deferred-comment-state'

interface UseCommentStateActionsOptions {
  comments: CommentModel[]
  listKey: string
  scope: CommentListScope
  selectAllMode: boolean
  selectedCount: number
  selection: ListSelectionAPI<CommentModel>
  setSelectAllMode: (value: boolean) => void
}

export function useCommentStateActions(options: UseCommentStateActionsOptions) {
  const changeState = useDeferredCommentState()
  const latest = useRef(options)
  latest.current = options

  const markOne = (id: string, state: CommentState) => {
    const { scope, selection } = latest.current
    if (selection.isSelected(id) && !stateBelongsToTab(state, scope.tab)) {
      selection.toggle(id)
    }
    changeState({ count: 1, ids: [id], state })
  }

  const markSelection = (state: CommentState) => {
    const {
      comments,
      listKey,
      scope,
      selectAllMode,
      selectedCount,
      selection,
    } = latest.current
    const selectedIds = Array.from(selection.selectedIds)
    const targetIds = selectAllMode
      ? comments.map((comment) => comment.id)
      : selection.getSelectedTargets().map((comment) => comment.id)

    changeState({
      count: selectedCount,
      ids: targetIds,
      onUndo: () => {
        const current = latest.current
        if (
          current.listKey !== listKey ||
          current.selectAllMode ||
          current.selection.size > 0
        ) {
          return
        }
        for (const id of selectedIds) current.selection.toggle(id)
        if (selectAllMode) current.setSelectAllMode(true)
      },
      scope: selectAllMode ? buildSelectAllScope(scope) : undefined,
      state,
    })
    selection.clear()
  }

  return { markOne, markSelection }
}
