import { describe, expect, it } from 'vitest'

import type { AITask } from '~/api/tasks'
import { AITaskStatus, AITaskType } from '~/api/tasks'

import { buildTimeline, getTaskTarget } from './task-timeline'

function task(patch: Partial<AITask>): AITask {
  return {
    createdAt: 1000,
    id: 't1',
    logs: [],
    payload: {},
    retryCount: 0,
    status: AITaskStatus.Pending,
    type: AITaskType.Summary,
    ...patch,
  }
}

describe('buildTimeline', () => {
  it('ends a failed task at a failed stage even without completedAt', () => {
    const stages = buildTimeline(
      task({ startedAt: 2000, status: AITaskStatus.Failed }),
      5000,
    )
    expect(stages.at(-1)).toMatchObject({
      key: 'end',
      labelKey: 'tasks.timeline.failed',
      state: 'done',
      tone: 'danger',
    })
    expect(stages.map((s) => s.key)).not.toContain('running')
  })

  it('ends a cancelled task at a cancelled stage', () => {
    const stages = buildTimeline(
      task({ completedAt: 3000, status: AITaskStatus.Cancelled }),
      5000,
    )
    expect(stages.at(-1)).toMatchObject({
      labelKey: 'tasks.timeline.cancelled',
      timestamp: 3000,
      tone: 'muted',
    })
  })

  it('ends a partially failed task at a warning stage', () => {
    const stages = buildTimeline(
      task({ completedAt: 3000, status: AITaskStatus.PartialFailed }),
      5000,
    )
    expect(stages.at(-1)).toMatchObject({
      labelKey: 'tasks.timeline.partialFailed',
      tone: 'warning',
    })
  })

  it('keeps a running task open with a pending completion stage', () => {
    const stages = buildTimeline(
      task({ startedAt: 2000, status: AITaskStatus.Running }),
      5000,
    )
    expect(stages.map((s) => s.key)).toEqual([
      'created',
      'started',
      'running',
      'end',
    ])
    expect(stages.at(-1)).toMatchObject({
      labelKey: 'tasks.timeline.completed',
      state: 'pending',
    })
  })
})

describe('getTaskTarget', () => {
  it('links an article task to its editor by ref type', () => {
    expect(
      getTaskTarget(task({ payload: { refId: 'n1', refType: 'note' } })),
    ).toEqual({ kind: 'article', to: '/notes/edit?id=n1' })
  })

  it('has no target for an article task without a known ref type', () => {
    expect(getTaskTarget(task({ payload: { refId: 'x1' } }))).toBeNull()
  })

  it('targets the enrichment cache entry of a refresh task', () => {
    expect(
      getTaskTarget(
        task({
          payload: {
            externalId: 'movie:1',
            locale: 'en',
            provider: 'tmdb',
          },
          type: AITaskType.EnrichmentRefresh,
        }),
      ),
    ).toEqual({
      externalId: 'movie:1',
      kind: 'enrichment',
      locale: 'en',
      provider: 'tmdb',
    })
  })
})
