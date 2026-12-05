import { useCallback, useRef, useState } from 'react'
import { toast } from 'sonner'

import type { BackupFile } from '~/api/backups'
import { createBackup, rollbackBackup } from '~/api/backups'
import { useI18n } from '~/i18n'

import { presentRestoreBackupKey } from '../components/BackupKeyModals'
import { presentRollbackConfirm } from '../components/RollbackConfirmDialog'
import type { RollbackOutcome } from '../utils/rollback-flow'
import { createRollbackAttempt } from '../utils/rollback-flow'

export function useBackupRollback(invalidate: () => Promise<unknown>) {
  const { t } = useI18n()
  const [rollingBack, setRollingBack] = useState(false)
  const inFlight = useRef(false)

  const run = useCallback(
    async (item: BackupFile) => {
      const choice = await presentRollbackConfirm(item.filename)
      if (!choice) return
      let toastId: number | string | undefined
      const attempt = createRollbackAttempt({
        backupFirst: choice.backupFirst,
        createBackup,
        onStage: (stage) => {
          toastId = toast.loading(
            t(
              stage === 'backup'
                ? 'backup.toast.safetyBackupRunning'
                : 'backup.toast.rollingBack',
            ),
            { id: toastId },
          )
        },
        rollback: (decryptionKey) =>
          rollbackBackup({ filename: item.filename, decryptionKey }),
      })

      const announce = async (outcome: RollbackOutcome) => {
        if (outcome === 'backup-failed') {
          toast.error(t('backup.toast.safetyBackupFailed'), { id: toastId })
          return
        }
        if (outcome === 'rollback-failed') {
          toast.error(t('backup.toast.rollbackFailed'), { id: toastId })
          return
        }
        await invalidate()
        toast.success(t('backup.toast.rollbackSuccess'), {
          action: {
            label: t('backup.toast.reload'),
            onClick: () => location.reload(),
          },
          duration: Number.POSITIVE_INFINITY,
          id: toastId,
        })
      }

      const execute = async (decryptionKey?: string) => {
        setRollingBack(true)
        try {
          return await attempt(decryptionKey)
        } finally {
          setRollingBack(false)
        }
      }

      if (!item.encrypted) {
        await announce(await execute())
        return
      }
      await presentRestoreBackupKey(async (decryptionKey) => {
        const outcome = await execute(decryptionKey)
        if (outcome === 'rollback-failed') {
          if (toastId !== undefined) toast.dismiss(toastId)
          throw new Error(t('backup.key.restoreFailed'))
        }
        await announce(outcome)
      })
    },
    [invalidate, t],
  )

  const rollback = useCallback(
    async (item: BackupFile) => {
      if (inFlight.current) return
      inFlight.current = true
      try {
        await run(item)
      } finally {
        inFlight.current = false
      }
    },
    [run],
  )

  return { rollback, rollingBack }
}
