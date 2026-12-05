import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useCallback } from 'react'
import { toast } from 'sonner'

import type { BackupFile, BackupRestoreInput } from '~/api/backups'
import {
  createBackup,
  deleteBackup,
  downloadBackup,
  rollbackBackup,
  uploadAndRestoreBackup,
} from '~/api/backups'
import { useI18n } from '~/i18n'
import { adminQueryKeys } from '~/query/keys'
import { confirmDialog } from '~/ui/feedback/confirm'

import {
  presentBackupRestore,
  presentRestoreBackupKey,
} from '../components/BackupKeyModals'
import { presentRollbackConfirm } from '../components/RollbackConfirmDialog'
import { saveBackupBlob } from '../utils/backup-file'
import type { RollbackOutcome } from '../utils/rollback-flow'
import { runRollback } from '../utils/rollback-flow'

export function useBackupOperations(options: {
  onCreated: (filename: string) => void
  onRemoved: (filenames: string[]) => void
}) {
  const { t } = useI18n()
  const queryClient = useQueryClient()

  const readFilenames = useCallback(
    () =>
      (
        queryClient.getQueryData<BackupFile[]>(adminQueryKeys.backups.list()) ??
        []
      ).map((item) => item.filename),
    [queryClient],
  )

  const invalidate = useCallback(
    () =>
      queryClient.invalidateQueries({ queryKey: adminQueryKeys.backups.root }),
    [queryClient],
  )

  const createMutation = useMutation({
    mutationFn: async () => {
      const before = new Set(readFilenames())
      return { before, blob: await createBackup() }
    },
    onError: () => {
      toast.error(t('backup.toast.createFailed'))
    },
    onSuccess: async ({ before, blob }) => {
      toast.success(t('backup.toast.createSuccess'))
      saveBackupBlob(blob, 'backup')
      await invalidate()
      const created = readFilenames()
        .filter((filename) => !before.has(filename))
        .sort((a, b) => b.localeCompare(a))[0]
      if (created) options.onCreated(created)
    },
  })

  const uploadMutation = useMutation({
    mutationFn: (input: BackupRestoreInput) => uploadAndRestoreBackup(input),
    onSuccess: () => {
      toast.success(t('backup.toast.uploadSuccess'))
      setTimeout(() => {
        location.reload()
      }, 1000)
    },
  })

  const deleteMutation = useMutation({
    mutationFn: deleteBackup,
    onError: () => {
      toast.error(t('backup.toast.deleteFailed'))
    },
    onSuccess: async (_, filename) => {
      toast.success(t('backup.toast.deleteSuccess'))
      options.onRemoved([filename])
      await invalidate()
    },
  })

  const downloadMutation = useMutation({
    mutationFn: async (filename: string) => ({
      blob: await downloadBackup(filename),
      filename,
    }),
    onError: () => {
      toast.error(t('backup.toast.downloadFailed'))
    },
    onSuccess: ({ blob, filename }) => {
      toast.success(t('backup.toast.downloadSuccess'))
      saveBackupBlob(blob, filename)
    },
  })

  const batchDeleteMutation = useMutation({
    mutationFn: async (filenames: string[]) => {
      const results = await Promise.allSettled(
        filenames.map((filename) => deleteBackup(filename)),
      )
      return {
        failedCount: results.filter((result) => result.status === 'rejected')
          .length,
        successfulFilenames: filenames.filter(
          (_, index) => results[index].status === 'fulfilled',
        ),
      }
    },
    onSuccess: async ({ failedCount, successfulFilenames }) => {
      options.onRemoved(successfulFilenames)
      if (failedCount > 0) {
        toast.warning(
          t('backup.toast.batchPartial', {
            failed: failedCount,
            success: successfulFilenames.length,
          }),
        )
      } else {
        toast.success(
          t('backup.toast.batchSuccess', {
            count: successfulFilenames.length,
          }),
        )
      }
      await invalidate()
    },
  })

  const announceRollback = useCallback(
    async (outcome: RollbackOutcome) => {
      if (outcome === 'backup-failed') {
        toast.error(t('backup.toast.safetyBackupFailed'))
        return
      }
      if (outcome === 'rollback-failed') {
        toast.error(t('backup.toast.rollbackFailed'))
        return
      }
      await invalidate()
      toast.success(t('backup.toast.rollbackSuccess'), {
        action: {
          label: t('backup.toast.reload'),
          onClick: () => location.reload(),
        },
        duration: Number.POSITIVE_INFINITY,
      })
    },
    [invalidate, t],
  )

  const rollback = useCallback(
    async (item: BackupFile) => {
      const choice = await presentRollbackConfirm(item.filename)
      if (!choice) return
      const execute = (decryptionKey?: string) =>
        runRollback({
          backupFirst: choice.backupFirst,
          createBackup,
          rollback: () =>
            rollbackBackup({ filename: item.filename, decryptionKey }),
        })
      if (!item.encrypted) {
        await announceRollback(await execute())
        return
      }
      void presentRestoreBackupKey(async (decryptionKey) => {
        const outcome = await execute(decryptionKey)
        if (outcome === 'rollback-failed') {
          throw new Error(t('backup.key.restoreFailed'))
        }
        await announceRollback(outcome)
      })
    },
    [announceRollback, t],
  )

  const remove = async (item: BackupFile) => {
    const ok = await confirmDialog({
      confirmText: t('common.delete'),
      description: item.filename,
      destructive: true,
      title: t('backup.confirm.deleteTitle'),
    })
    if (ok) deleteMutation.mutate(item.filename)
  }

  const removeMany = async (filenames: string[]) => {
    const ok = await confirmDialog({
      destructive: true,
      title: t('backup.actions.confirmBatchDelete', {
        count: filenames.length,
      }),
    })
    if (ok) batchDeleteMutation.mutate(filenames)
  }

  const restoreFromFile = async (file: File) => {
    try {
      await presentBackupRestore(file, (decryptionKey) =>
        uploadMutation.mutateAsync({ file, decryptionKey }),
      )
    } catch {
      toast.error(t('backup.toast.uploadFailed'))
    }
  }

  return {
    create: () => createMutation.mutate(),
    creating: createMutation.isPending,
    download: (item: BackupFile) => downloadMutation.mutate(item.filename),
    remove,
    removeMany,
    removingMany: batchDeleteMutation.isPending,
    restoreFromFile,
    restoring: uploadMutation.isPending,
    rollback,
  }
}
