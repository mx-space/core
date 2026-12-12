import { useMutation } from '@tanstack/react-query'
import { toast } from 'sonner'

import type { BatchResult } from '~/data/resource/batch'
import { useI18n } from '~/i18n'
import { confirmDialog } from '~/ui/feedback/confirm'

export function useBulkDelete(options: {
  onSettled: () => Promise<void> | void
  remove: (ids: string[]) => Promise<BatchResult>
}) {
  const { t } = useI18n()
  const mutation = useMutation({
    mutationFn: options.remove,
    onSuccess: async ({ failedCount, successCount }) => {
      if (failedCount > 0) {
        toast.warning(
          t('common.batch.partial', {
            failed: failedCount,
            success: successCount,
          }),
        )
      } else {
        toast.success(t('common.batch.done', { count: successCount }))
      }
      await options.onSettled()
    },
  })

  const run = async (ids: string[]) => {
    if (ids.length === 0) return
    const ok = await confirmDialog({
      confirmText: t('common.delete'),
      destructive: true,
      title: t('common.batch.confirmDelete', { count: ids.length }),
    })
    if (ok) mutation.mutate(ids)
  }

  return { isPending: mutation.isPending, run }
}
