import type { ScriptProgressEvent } from '~/vendor/rich-editor/utils/code-mode'

export interface ScriptCallProgress {
  name: string
  summary: string
  startedAt: number
  finishedAt?: number
  ok?: boolean
}

/** One repl script as the editor watched it run; lives only in this page. */
export interface ScriptProgress {
  script: string
  startedAt: number
  finishedAt?: number
  ok?: boolean
  calls: ScriptCallProgress[]
  logs: string[]
}

const MAX_LOGS = 200
const MAX_CALLS = 200
const MAX_SCRIPTS = 100

export type ScriptProgressStore = ReturnType<typeof createScriptProgressStore>

/** Script progress keyed by the repl tool call that started it. */
export function createScriptProgressStore() {
  const byCall = new Map<string, ScriptProgress>()
  const callOfScript = new Map<string, string>()
  // Calls past MAX_CALLS drop the oldest; a call's index maps to its position after the drops.
  const dropped = new Map<string, number>()
  const listeners = new Set<() => void>()

  const update = (
    script: string,
    change: (current: ScriptProgress, callId: string) => ScriptProgress,
  ) => {
    const callId = callOfScript.get(script)
    const current = callId ? byCall.get(callId) : undefined
    if (!callId || !current) return
    byCall.set(callId, change(current, callId))
    for (const listener of listeners) listener()
  }

  const apply = (event: ScriptProgressEvent) => {
    switch (event.type) {
      case 'start': {
        if (!event.toolCallId) {
          callOfScript.delete(event.script)
          return
        }
        callOfScript.set(event.script, event.toolCallId)
        dropped.set(event.toolCallId, 0)
        byCall.set(event.toolCallId, {
          script: event.script,
          startedAt: event.at,
          calls: [],
          logs: [],
        })
        if (byCall.size > MAX_SCRIPTS) {
          const oldest = byCall.keys().next().value as string
          byCall.delete(oldest)
          dropped.delete(oldest)
        }
        for (const listener of listeners) listener()
        return
      }
      case 'call': {
        update(event.script, (current, callId) => {
          const calls = [
            ...current.calls,
            { name: event.name, summary: event.summary, startedAt: event.at },
          ]
          if (calls.length > MAX_CALLS) {
            calls.shift()
            dropped.set(callId, (dropped.get(callId) ?? 0) + 1)
          }
          return { ...current, calls }
        })
        return
      }
      case 'call-end': {
        update(event.script, (current, callId) => {
          const offset = event.index - (dropped.get(callId) ?? 0)
          return {
            ...current,
            calls: current.calls.map((call, position) =>
              position === offset
                ? { ...call, finishedAt: event.at, ok: event.ok }
                : call,
            ),
          }
        })
        return
      }
      case 'log': {
        update(event.script, (current) => ({
          ...current,
          logs: [...current.logs, event.line].slice(-MAX_LOGS),
        }))
        return
      }
      case 'end': {
        update(event.script, (current) => ({
          ...current,
          finishedAt: event.at,
          ok: event.ok,
        }))
      }
    }
  }

  return {
    apply,
    get: (toolCallId: string) => byCall.get(toolCallId),
    subscribe: (listener: () => void) => {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
  }
}
