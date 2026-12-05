import { Loader2 } from 'lucide-react'

import type { AITask } from '~/api/tasks'
import { useI18n } from '~/i18n'
import { cn } from '~/utils/cn'

import type { TimelineStage } from '../utils/task-timeline'
import { buildTimeline } from '../utils/task-timeline'
import { formatAbsoluteTimestamp } from '../utils/tasks'

export function TaskTimeline(props: { task: AITask }) {
  const { t } = useI18n()
  const stages = buildTimeline(props.task, Date.now())

  return (
    <section className="mb-6">
      <h3 className="mb-3 text-xs font-medium uppercase tracking-wide text-fg-muted">
        {t('tasks.timeline.title')}
      </h3>
      <ol>
        {stages.map((stage, index) => (
          <li className="flex items-stretch gap-3 text-sm" key={stage.key}>
            <div className="flex flex-col items-center pt-1">
              <StageMarker state={stage.state} tone={stage.tone} />
              {index < stages.length - 1 ? (
                <span className="mt-1 w-px flex-1 bg-border" />
              ) : null}
            </div>
            <div
              className={cn(
                'min-w-0 flex-1',
                index < stages.length - 1 && 'pb-3',
              )}
            >
              <div className="flex items-baseline justify-between gap-2">
                <span
                  className={cn(
                    'font-medium',
                    stage.state === 'pending' ? 'text-fg-subtle' : 'text-fg',
                  )}
                >
                  {t(stage.labelKey)}
                </span>
                {stage.duration ? (
                  <span className="shrink-0 text-xs tabular-nums text-fg-subtle">
                    {stage.duration}
                  </span>
                ) : null}
              </div>
              <div className="mt-0.5 text-xs tabular-nums text-fg-muted">
                {stage.timestamp
                  ? formatAbsoluteTimestamp(stage.timestamp)
                  : t('tasks.timeline.notReached')}
              </div>
            </div>
          </li>
        ))}
      </ol>
    </section>
  )
}

const toneClass: Record<TimelineStage['tone'], string> = {
  danger: 'border-danger bg-danger',
  muted: 'border-fg-subtle bg-fg-subtle',
  success: 'border-success bg-success',
  warning: 'border-warning bg-warning',
}

function StageMarker(props: {
  state: TimelineStage['state']
  tone: TimelineStage['tone']
}) {
  if (props.state === 'active') {
    return (
      <Loader2 aria-hidden="true" className="size-3 animate-spin text-info" />
    )
  }
  return (
    <span
      aria-hidden="true"
      className={cn(
        'size-2.5 rounded-full border',
        props.state === 'done'
          ? toneClass[props.tone]
          : 'border-border-strong bg-surface-card',
      )}
    />
  )
}
