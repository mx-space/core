import type { ToolCallGroupItem } from '@haklex/rich-agent-core'
import { Check, Loader2, X } from 'lucide-react'
import { useEffect, useState } from 'react'

import { useI18n } from '~/i18n'
import { cn } from '~/utils/cn'

import type { MergedScript } from './agent-process'
import { DetailBlock, StepChevron, StepIcon } from './process-step-parts'
import { useScriptProgress } from './script-progress-context'
import type { ScriptCallProgress } from './script-progress-store'

const LIVE_CALLS = 8
const LIVE_LOGS = 6

type Status = ToolCallGroupItem['status']

function StatusIcon({
  status,
  small,
}: {
  status: Status | 'error'
  small?: boolean
}) {
  const size = small ? 'size-3' : 'size-3.5'
  if (status === 'running' || status === 'pending')
    return <Loader2 aria-hidden="true" className={cn(size, 'animate-spin')} />
  if (status === 'error')
    return <X aria-hidden="true" className={cn(size, 'text-danger')} />
  return <Check aria-hidden="true" className={size} />
}

const seconds = (ms: number) =>
  ms < 1000 ? `${(ms / 1000).toFixed(1)}s` : `${Math.round(ms / 1000)}s`

/** Re-renders every second while a script runs, so its elapsed time moves. */
function useNow(active: boolean) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    if (!active) return
    const timer = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(timer)
  }, [active])
  return active ? Math.max(now, Date.now()) : now
}

function CallRow({ call }: { call: ScriptCallProgress }) {
  const status: Status | 'error' =
    call.finishedAt === undefined ? 'running' : call.ok ? 'completed' : 'error'
  return (
    <li className="flex h-6 min-w-0 items-center gap-2 text-sm">
      <span className="flex size-3 shrink-0 items-center justify-center text-fg-subtle">
        <StatusIcon small status={status} />
      </span>
      <span className="shrink-0 font-mono text-fg-muted">{call.name}</span>
      <span className="min-w-0 flex-1 truncate text-fg-subtle">
        {call.summary}
      </span>
      {call.finishedAt === undefined ? null : (
        <span className="shrink-0 tabular-nums text-fg-subtle">
          {seconds(call.finishedAt - call.startedAt)}
        </span>
      )}
    </li>
  )
}

/** A repl step: one row for the whole script, with the functions it called and what it logged. */
export function ScriptStep(props: {
  item: ToolCallGroupItem
  merged: MergedScript
}) {
  const { t } = useI18n()
  const { item, merged } = props
  const progress = useScriptProgress(item.id)
  const running = progress
    ? progress.finishedAt === undefined
    : merged.status === 'running' || merged.status === 'pending'
  const failed = progress
    ? progress.finishedAt !== undefined && !progress.ok
    : merged.status === 'error'
  const status: Status | 'error' = running
    ? 'running'
    : failed
      ? 'error'
      : 'completed'
  const [open, setOpen] = useState<boolean | null>(null)
  const expanded = open ?? (running || failed)
  const now = useNow(running)
  const startedAt = progress?.startedAt ?? item.startedAt
  const finishedAt = progress?.finishedAt ?? merged.finishedAt
  const elapsed =
    startedAt === undefined
      ? undefined
      : (running ? now : (finishedAt ?? now)) - startedAt
  const calls = progress?.calls ?? []
  const logs = progress?.logs ?? []
  const code = typeof item.params.code === 'string' ? item.params.code : ''

  return (
    <li className="min-w-0" data-process-step="">
      <button
        className="group flex h-7 w-full min-w-0 items-center gap-2 text-left text-sm"
        onClick={() => setOpen(!expanded)}
        type="button"
      >
        <StepIcon>
          <StatusIcon status={status} />
        </StepIcon>
        <span className="shrink-0 font-mono text-fg">{item.toolName}</span>
        <span
          className={cn(
            'min-w-0 flex-1 truncate',
            failed ? 'text-danger' : 'text-fg-subtle',
          )}
        >
          {item.description}
        </span>
        {elapsed === undefined ? null : (
          <span className="shrink-0 tabular-nums text-fg-subtle">
            {seconds(elapsed)}
          </span>
        )}
        <StepChevron open={expanded} />
      </button>
      {expanded ? (
        <div className="mb-1.5 ml-6 flex min-w-0 flex-col gap-2">
          {calls.length ? (
            <ol className="m-0 min-w-0 list-none p-0">
              {(running ? calls.slice(-LIVE_CALLS) : calls).map(
                (call, index) => (
                  <CallRow call={call} key={`${call.startedAt}-${index}`} />
                ),
              )}
            </ol>
          ) : null}
          {logs.length ? (
            <DetailBlock
              label={t('write.agent.process.logs')}
              text={(running ? logs.slice(-LIVE_LOGS) : logs).join('\n')}
            />
          ) : null}
          {!running && code ? (
            <DetailBlock label={t('write.agent.process.code')} text={code} />
          ) : null}
          {!running && merged.result ? (
            <DetailBlock
              label={t('write.agent.process.result')}
              text={merged.result}
            />
          ) : null}
          {!running && merged.error ? (
            <DetailBlock
              label={t('write.agent.process.error')}
              text={merged.error}
              tone="error"
            />
          ) : null}
        </div>
      ) : null}
    </li>
  )
}
