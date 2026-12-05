import type { ReactNode } from 'react'
import { toast } from 'sonner'

export interface ToastUndoOptions {
  message: ReactNode
  undoLabel: ReactNode
  commit: () => unknown
  onUndo?: () => void
  ms?: number
}

export function toastUndo(options: ToastUndoOptions) {
  const ms = options.ms ?? 5000
  let settled = false

  const settle = () => {
    if (settled) return false
    settled = true
    window.clearTimeout(timer)
    window.removeEventListener('pagehide', flush)
    return true
  }

  const flush = () => {
    if (settle()) void options.commit()
  }

  const undo = () => {
    if (settle()) options.onUndo?.()
  }

  const timer = window.setTimeout(flush, ms)
  window.addEventListener('pagehide', flush)

  toast(options.message, {
    duration: ms,
    action: { label: options.undoLabel, onClick: undo },
  })

  return { undo, flush }
}
