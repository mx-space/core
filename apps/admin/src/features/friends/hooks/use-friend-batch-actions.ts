import { useMutation, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'

import type { BatchResult } from '~/data/resource/batch'
import {
  auditPassLinks,
  removeLinks,
  setLinksState,
} from '~/data/resources/link.mutations'
import { useI18n } from '~/i18n'
import type { LinkModel } from '~/models/link'
import { LinkState } from '~/models/link'
import { confirmDialog } from '~/ui/feedback/confirm'

import { friendsQueryKey } from '../constants'

export function useFriendBatchActions(options: { onSettled: () => void }) {
  const { t } = useI18n()
  const queryClient = useQueryClient()

  const report = async (result: BatchResult, singleMessage: string) => {
    if (result.failedCount > 0) {
      toast.warning(
        t('common.batch.partial', {
          failed: result.failedCount,
          success: result.successCount,
        }),
      )
    } else if (result.successCount === 1) {
      toast.success(singleMessage)
    } else {
      toast.success(t('common.batch.done', { count: result.successCount }))
    }
    options.onSettled()
    await queryClient.invalidateQueries({ queryKey: friendsQueryKey })
  }

  const approveMutation = useMutation({
    mutationFn: auditPassLinks,
    onSuccess: (result) => report(result, t('friends.toast.auditPass')),
  })

  const rejectSilentlyMutation = useMutation({
    mutationFn: (ids: string[]) => setLinksState(ids, LinkState.Reject),
    onSuccess: (result) => report(result, t('friends.toast.stateUpdated')),
  })

  const removeMutation = useMutation({
    mutationFn: removeLinks,
    onSuccess: (result) => report(result, t('friends.toast.deleted')),
  })

  const ids = (links: LinkModel[]) => links.map((link) => link.id)

  return {
    approve: async (links: LinkModel[]) => {
      if (links.length === 0) return
      if (links.length > 1) {
        const ok = await confirmDialog({
          title: t('friends.confirmApprove.batch', { count: links.length }),
        })
        if (!ok) return
      }
      approveMutation.mutate(ids(links))
    },
    isPending:
      approveMutation.isPending ||
      rejectSilentlyMutation.isPending ||
      removeMutation.isPending,
    rejectSilently: (links: LinkModel[]) => {
      if (links.length === 0) return
      rejectSilentlyMutation.mutate(ids(links))
    },
    remove: async (links: LinkModel[]) => {
      if (links.length === 0) return
      const ok = await confirmDialog({
        confirmText: t('friends.row.remove'),
        description: links.length === 1 ? links[0].name : undefined,
        destructive: true,
        title:
          links.length === 1
            ? t('friends.row.remove')
            : t('friends.confirmRemove.batch', { count: links.length }),
      })
      if (ok) removeMutation.mutate(ids(links))
    },
  }
}
