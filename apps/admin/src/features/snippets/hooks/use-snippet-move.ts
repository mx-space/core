import type { DragEvent } from 'react'
import { useCallback } from 'react'
import { toast } from 'sonner'

import { useI18n } from '~/i18n'

import { basenameOf } from '../components/SnippetMovePicker'
import { getParentPrefix } from '../utils/snippet-tree-paths'
import { getErrorMessage } from '../utils/snippets'
import type { SnippetMovePickerState } from './use-snippet-row-actions'
import type { useSnippetVfs } from './use-snippet-vfs'
import { useTreeDrag } from './use-tree-drag'

interface UseSnippetMoveArgs {
  checked: Set<string>
  clearChecked: () => void
  movePicker: SnippetMovePickerState | null
  vfs: ReturnType<typeof useSnippetVfs>
}

export function useSnippetMove(args: UseSnippetMoveArgs) {
  const { t } = useI18n()
  const { checked, clearChecked, movePicker, vfs } = args

  const commitSingleMove = useCallback(
    async (args: { from: string; recursive: boolean; to: string }) => {
      const targetPrefix = getParentPrefix(
        args.to.endsWith('/') ? args.to.slice(0, -1) : args.to,
      )
      try {
        await vfs.move(args)
        toast.success(t('snippets.toast.moved', { target: targetPrefix }))
      } catch (error) {
        toast.error(getErrorMessage(error, t('snippets.toast.moveFailed')))
        throw error
      }
    },
    [t, vfs],
  )

  const handleMoveCommit = useCallback(
    async (targetPrefix: string) => {
      if (!movePicker) return
      const { isFolder, paths } = movePicker
      if (paths.length === 0) return
      if (paths.length === 1) {
        const from = paths[0]
        const base = basenameOf(from)
        const to = isFolder
          ? `${targetPrefix}${base}/`
          : `${targetPrefix}${base}`
        await commitSingleMove({ from, recursive: isFolder, to })
        return
      }
      const moves = paths.map((from) => ({
        from,
        to: `${targetPrefix}${basenameOf(from)}`,
      }))
      const result = await vfs.batchMove(moves)
      if (result.failed.length === 0) {
        toast.success(t('snippets.toast.movedN', { count: result.ok }))
      } else {
        toast.error(
          t('snippets.toast.movedPartial', {
            failed: result.failed.length,
            ok: result.ok,
            total: paths.length,
          }),
        )
      }
      if (result.ok > 0) clearChecked()
    },
    [clearChecked, commitSingleMove, movePicker, t, vfs],
  )

  const treeDrag = useTreeDrag({
    checkedSize: checked.size,
    clearChecked,
    isChecked: useCallback((path: string) => checked.has(path), [checked]),
    onCommitMove: commitSingleMove,
  })

  const handleRootDragOver = useCallback(
    (event: DragEvent<HTMLDivElement>) => {
      if (event.target !== event.currentTarget) return
      if (!treeDrag.isLegalTarget('')) return
      event.preventDefault()
      event.dataTransfer.dropEffect = 'move'
    },
    [treeDrag],
  )

  const handleRootDrop = useCallback(
    (event: DragEvent<HTMLDivElement>) => {
      if (event.target !== event.currentTarget) return
      if (!treeDrag.isLegalTarget('')) return
      event.preventDefault()
      void treeDrag.onDropTo('')
    },
    [treeDrag],
  )

  return { handleMoveCommit, handleRootDragOver, handleRootDrop, treeDrag }
}
