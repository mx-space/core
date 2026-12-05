import { useMutation } from '@tanstack/react-query'
import { useCallback } from 'react'
import { toast } from 'sonner'

import {
  deleteSnippet,
  deleteSnippetByPath,
  resetFunctionSnippet,
} from '~/api/snippets'
import { useI18n } from '~/i18n'
import type { SnippetModel } from '~/models/snippet'
import { SnippetType } from '~/models/snippet'
import { confirmDialog } from '~/ui/feedback/confirm'

import { getErrorMessage } from '../utils/snippets'
import type { useSnippetVfs } from './use-snippet-vfs'

interface UseSnippetDeletionArgs {
  checked: Set<string>
  clearChecked: () => void
  closeDetail: () => void
  invalidateSnippets: () => Promise<void>
  snippets: SnippetModel[]
  vfs: ReturnType<typeof useSnippetVfs>
}

export function useSnippetDeletion(args: UseSnippetDeletionArgs) {
  const { t } = useI18n()
  const {
    checked,
    clearChecked,
    closeDetail,
    invalidateSnippets,
    snippets,
    vfs,
  } = args

  const deleteMutation = useMutation({
    mutationFn: deleteSnippet,
    onError: (error: unknown) =>
      toast.error(getErrorMessage(error, t('snippets.toast.deleteFailed'))),
    onSuccess: async () => {
      toast.success(t('snippets.toast.deleted'))
      closeDetail()
      await invalidateSnippets()
    },
  })

  const deleteFolderMutation = useMutation({
    mutationFn: (path: string) => deleteSnippetByPath(path, true),
    onError: (error: unknown) =>
      toast.error(getErrorMessage(error, t('snippets.toast.deleteFailed'))),
    onSuccess: async () => {
      toast.success(t('snippets.toast.deleted'))
      await invalidateSnippets()
    },
  })

  const resetMutation = useMutation({
    mutationFn: resetFunctionSnippet,
    onError: (error: unknown) =>
      toast.error(getErrorMessage(error, t('snippets.toast.resetFailed'))),
    onSuccess: async () => {
      toast.success(t('snippets.toast.reset'))
      await invalidateSnippets()
    },
  })

  const runBatchDelete = useCallback(async () => {
    const paths = [...checked]
    if (paths.length === 0) return
    const confirmed = await confirmDialog({
      destructive: true,
      title: t('snippets.confirm.batchDelete', { count: paths.length }),
    })
    if (!confirmed) return
    const result = await vfs.batchDelete(paths)
    if (result.failed.length === 0) {
      toast.success(t('snippets.toast.batchDeleted', { ok: result.ok }))
    } else {
      toast.error(
        t('snippets.toast.batchDeletedPartial', {
          failed: result.failed.length,
          ok: result.ok,
        }),
      )
    }
    clearChecked()
  }, [checked, clearChecked, t, vfs])

  const requestDelete = useCallback(
    async (snippet: SnippetModel) => {
      const isReset = snippet.builtIn && snippet.type === SnippetType.Function
      const confirmed = await confirmDialog({
        destructive: !isReset,
        title: isReset
          ? t('snippets.confirm.resetBuiltIn', { name: snippet.path })
          : t('snippets.confirm.delete', { name: snippet.path }),
      })
      if (!confirmed) return
      if (isReset) {
        resetMutation.mutate(snippet.id)
      } else {
        deleteMutation.mutate(snippet.id)
      }
    },
    [deleteMutation, resetMutation, t],
  )

  const handleTreeDelete = useCallback(
    async (path: string) => {
      if (checked.size > 0 && checked.has(path)) {
        void runBatchDelete()
        return
      }
      const file = snippets.find((entry) => entry.path === path)
      if (file) {
        void requestDelete(file)
        return
      }
      const confirmed = await confirmDialog({
        destructive: true,
        title: t('snippets.confirm.delete', { name: path }),
      })
      if (!confirmed) return
      deleteFolderMutation.mutate(path)
    },
    [checked, deleteFolderMutation, requestDelete, runBatchDelete, snippets, t],
  )

  return {
    deleteFolder: deleteFolderMutation.mutate,
    deletingFileId: deleteMutation.isPending ? deleteMutation.variables : null,
    deletingFolderPath: deleteFolderMutation.isPending
      ? (deleteFolderMutation.variables ?? null)
      : null,
    handleTreeDelete,
    isDeleting: deleteMutation.isPending,
    isResetting: resetMutation.isPending,
    requestDelete,
    runBatchDelete,
  }
}
