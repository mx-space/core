import type { CommentModel, CommentTab } from '~/models/comment'
import { CommentState } from '~/models/comment'

export interface PendingCommentStateOp {
  ids: ReadonlySet<string>
  state: CommentState
}

export function pendingStateOf(
  id: string,
  ops: ReadonlyArray<PendingCommentStateOp>,
): CommentState | undefined {
  let state: CommentState | undefined
  for (const op of ops) {
    if (op.ids.has(id)) state = op.state
  }
  return state
}

export function stateBelongsToTab(state: CommentState, tab: CommentTab) {
  switch (tab) {
    case 'unread': {
      return state === CommentState.Unread
    }
    case 'read': {
      return state === CommentState.Read
    }
    case 'junk': {
      return state === CommentState.Junk
    }
    case 'awaiting': {
      return state !== CommentState.Junk
    }
    default: {
      return true
    }
  }
}

export function withPendingState(
  comment: CommentModel,
  ops: ReadonlyArray<PendingCommentStateOp>,
): CommentModel {
  const state = pendingStateOf(comment.id, ops)
  return state === undefined || state === comment.state
    ? comment
    : { ...comment, state }
}

export function applyPendingCommentStates(
  comments: CommentModel[],
  ops: ReadonlyArray<PendingCommentStateOp>,
  tab: CommentTab,
): CommentModel[] {
  if (ops.length === 0) return comments
  const visible: CommentModel[] = []
  for (const comment of comments) {
    const next = withPendingState(comment, ops)
    if (stateBelongsToTab(next.state, tab)) visible.push(next)
  }
  return visible
}
