import { useEffect, useRef } from 'react'

import type { CommentModel } from '~/models/comment'
import { CommentState } from '~/models/comment'

export const DWELL_MARK_READ_MS = 1000

function shouldMark(comment: CommentModel) {
  return (
    comment.state === CommentState.Unread &&
    comment.moderationStatus !== 'pending' &&
    comment.moderationStatus !== 'manual'
  )
}

const marked = new Set<string>()

export function useDwellMarkRead(
  comment: CommentModel | undefined,
  markRead: (id: string) => void,
) {
  const markReadRef = useRef(markRead)
  markReadRef.current = markRead
  const eligible = comment ? shouldMark(comment) : false
  const id = comment?.id

  useEffect(() => {
    if (!id || !eligible || marked.has(id)) return
    const timer = setTimeout(() => {
      marked.add(id)
      markReadRef.current(id)
    }, DWELL_MARK_READ_MS)
    return () => clearTimeout(timer)
  }, [eligible, id])
}
