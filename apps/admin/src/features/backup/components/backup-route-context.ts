import { createContext, useContext } from 'react'

import type { BackupFile } from '~/api/backups'
import type { ListAction } from '~/ui/list-actions'

export interface BackupRouteContextValue {
  actions: ListAction<BackupFile>[]
  onBack: () => void
}

export const BackupRouteContext = createContext<BackupRouteContextValue | null>(
  null,
)

export function useBackupRouteContext(): BackupRouteContextValue {
  const ctx = useContext(BackupRouteContext)
  if (!ctx) {
    throw new Error(
      'useBackupRouteContext must be used inside <BackupRouteContext.Provider>',
    )
  }
  return ctx
}
