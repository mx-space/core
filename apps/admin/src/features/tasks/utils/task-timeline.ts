import type { AITask } from '~/api/tasks'
import { AITaskStatus, AITaskType } from '~/api/tasks'

import { getEffectiveStatus } from './tasks'

export type TimelineLabelKey =
  | 'tasks.timeline.cancelled'
  | 'tasks.timeline.completed'
  | 'tasks.timeline.created'
  | 'tasks.timeline.failed'
  | 'tasks.timeline.partialFailed'
  | 'tasks.timeline.running'
  | 'tasks.timeline.started'

export interface TimelineStage {
  duration?: string
  key: 'created' | 'end' | 'running' | 'started'
  labelKey: TimelineLabelKey
  state: 'active' | 'done' | 'pending'
  timestamp?: number
  tone: 'danger' | 'muted' | 'success' | 'warning'
}

const endings: Partial<
  Record<
    AITaskStatus,
    { labelKey: TimelineLabelKey; tone: TimelineStage['tone'] }
  >
> = {
  [AITaskStatus.Cancelled]: {
    labelKey: 'tasks.timeline.cancelled',
    tone: 'muted',
  },
  [AITaskStatus.Completed]: {
    labelKey: 'tasks.timeline.completed',
    tone: 'success',
  },
  [AITaskStatus.Failed]: { labelKey: 'tasks.timeline.failed', tone: 'danger' },
  [AITaskStatus.PartialFailed]: {
    labelKey: 'tasks.timeline.partialFailed',
    tone: 'warning',
  },
}

function formatDuration(ms: number) {
  if (ms < 1000) return `${ms}ms`
  const s = Math.round(ms / 1000)
  if (s < 60) return `${s}s`
  const m = Math.floor(s / 60)
  const remS = s % 60
  if (m < 60) return remS ? `${m}m${remS}s` : `${m}m`
  const h = Math.floor(m / 60)
  return `${h}h${m % 60}m`
}

function relativeDuration(from?: number, to?: number) {
  if (!from || !to) return undefined
  const diff = to - from
  if (diff <= 0) return undefined
  return `+${formatDuration(diff)}`
}

export function buildTimeline(task: AITask, now: number): TimelineStage[] {
  const effective = getEffectiveStatus(task)
  const ending = effective === task.status ? endings[task.status] : undefined

  const stages: TimelineStage[] = [
    {
      key: 'created',
      labelKey: 'tasks.timeline.created',
      state: 'done',
      timestamp: task.createdAt,
      tone: 'success',
    },
    {
      duration: relativeDuration(task.createdAt, task.startedAt),
      key: 'started',
      labelKey: 'tasks.timeline.started',
      state: task.startedAt ? 'done' : 'pending',
      timestamp: task.startedAt,
      tone: 'success',
    },
  ]

  if (!ending && effective === AITaskStatus.Running && task.startedAt) {
    stages.push({
      duration: relativeDuration(task.startedAt, now),
      key: 'running',
      labelKey: 'tasks.timeline.running',
      state: 'active',
      tone: 'success',
    })
  }

  stages.push({
    duration: relativeDuration(
      task.startedAt ?? task.createdAt,
      task.completedAt,
    ),
    key: 'end',
    labelKey: ending?.labelKey ?? 'tasks.timeline.completed',
    state: ending ? 'done' : 'pending',
    timestamp: task.completedAt,
    tone: ending?.tone ?? 'success',
  })

  return stages
}

export type TaskTarget =
  | { kind: 'article'; to: string }
  | {
      externalId: string
      kind: 'enrichment'
      locale?: string
      provider: string
    }

const articleEditPaths: Record<string, string> = {
  note: '/notes/edit',
  page: '/pages/edit',
  post: '/posts/edit',
}

export function getTaskTarget(task: AITask): TaskTarget | null {
  const payload = task.payload
  if (task.type === AITaskType.EnrichmentRefresh) {
    const provider = payload.provider
    const externalId = payload.externalId
    if (typeof provider !== 'string' || typeof externalId !== 'string')
      return null
    const locale =
      typeof payload.locale === 'string' && payload.locale
        ? payload.locale
        : undefined
    return {
      externalId,
      kind: 'enrichment',
      provider,
      ...(locale ? { locale } : {}),
    }
  }
  const refId = payload.refId
  const base =
    typeof payload.refType === 'string'
      ? articleEditPaths[payload.refType]
      : undefined
  if (typeof refId !== 'string' || !refId || !base) return null
  return { kind: 'article', to: `${base}?id=${encodeURIComponent(refId)}` }
}
