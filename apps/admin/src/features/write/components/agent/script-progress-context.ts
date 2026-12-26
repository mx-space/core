import { createContext, useContext, useSyncExternalStore } from 'react'

import type {
  ScriptProgress,
  ScriptProgressStore,
} from './script-progress-store'

/** The live progress of repl scripts in this editor; null where nothing runs scripts (tests, history views). */
export const ScriptProgressContext = createContext<ScriptProgressStore | null>(
  null,
)

const noop = () => () => {}

/** What the script a repl tool call started is doing now, if it ran in this page. */
export function useScriptProgress(
  toolCallId: string,
): ScriptProgress | undefined {
  const store = useContext(ScriptProgressContext)
  return useSyncExternalStore(store?.subscribe ?? noop, () =>
    store?.get(toolCallId),
  )
}
