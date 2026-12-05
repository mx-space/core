import { createContext, useContext } from 'react'

import type { CronTaskDefinition } from '~/api/cron-tasks'
import type { ListAction } from '~/ui/list-actions'

export interface DefinitionsRouteContextValue {
  actions: ListAction<CronTaskDefinition>[]
  onBack: () => void
  onRun: (definition: CronTaskDefinition) => void
  running: boolean
}

export const DefinitionsRouteContext =
  createContext<DefinitionsRouteContextValue | null>(null)

export function useDefinitionsRouteContext(): DefinitionsRouteContextValue {
  const ctx = useContext(DefinitionsRouteContext)
  if (!ctx) {
    throw new Error(
      'useDefinitionsRouteContext must be used inside <DefinitionsRouteContext.Provider>',
    )
  }
  return ctx
}
