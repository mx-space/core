import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { toast } from 'sonner'

import { cleanupOrphanFiles, reconcileFileReferences } from '~/api/files'
import { useI18n } from '~/i18n'
import { confirmDialog } from '~/ui/feedback/confirm'

import {
  ReferenceReconcilePreview,
  runReferenceReconcileFlow,
} from '../components/ReferenceReconcilePreview'
import { filesQueryKey } from '../constants'
import { getErrorMessage } from '../utils/format'

export function useOrphanMaintenance(options: {
  setPage: (page: number) => void
}) {
  const { t } = useI18n()
  const queryClient = useQueryClient()
  const { setPage } = options
  const [reconcileFlowActive, setReconcileFlowActive] = useState(false)

  const cleanupMutation = useMutation({
    mutationFn: () => cleanupOrphanFiles(60),
    onError: (error: unknown) =>
      toast.error(getErrorMessage(error, t('files.toast.cleanupFailed'))),
    onSuccess: async (result) => {
      toast.success(
        t('files.toast.orphansCleaned', { count: result.deletedCount }),
      )
      setPage(1)
      await queryClient.invalidateQueries({ queryKey: filesQueryKey })
    },
  })

  const reconcileMutation = useMutation({
    mutationFn: (apply: boolean) => reconcileFileReferences(apply),
  })

  const confirmCleanup = async () => {
    const ok = await confirmDialog({
      destructive: true,
      title: t('files.orphans.confirmCleanup'),
    })
    if (!ok) return
    cleanupMutation.mutate()
  }

  const reconcileReferences = async () => {
    if (reconcileFlowActive) return
    setReconcileFlowActive(true)
    try {
      const appliedResult = await runReferenceReconcileFlow({
        confirm: (previewResult) =>
          confirmDialog({
            confirmText: t('files.orphans.reconcileApply'),
            description: <ReferenceReconcilePreview result={previewResult} />,
            title: t('files.orphans.reconcileConfirm'),
          }),
        onUpToDate: async () => {
          toast.success(t('files.toast.referencesUpToDate'))
          setPage(1)
          await queryClient.invalidateQueries({ queryKey: filesQueryKey })
        },
        scan: async (apply) => {
          const toastId = toast.loading(
            t(
              apply
                ? 'files.toast.referencesApplying'
                : 'files.toast.referencesScanning',
            ),
          )
          try {
            return await reconcileMutation.mutateAsync(apply)
          } finally {
            toast.dismiss(toastId)
          }
        },
      })
      if (!appliedResult) return
      toast.success(
        t('files.toast.referencesReconciled', {
          active: appliedResult.referencedFiles,
          isolated: appliedResult.isolatedFiles,
          usages: appliedResult.usages,
        }),
      )
      setPage(1)
      await queryClient.invalidateQueries({ queryKey: filesQueryKey })
    } catch (error) {
      toast.error(
        getErrorMessage(error, t('files.toast.referencesReconcileFailed')),
      )
    } finally {
      setReconcileFlowActive(false)
    }
  }

  return {
    cleanupPending: cleanupMutation.isPending,
    confirmCleanup,
    reconcileFlowActive,
    reconcileReferences,
  }
}
