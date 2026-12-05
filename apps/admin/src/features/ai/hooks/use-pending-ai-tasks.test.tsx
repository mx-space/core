import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, createElement } from 'react'
import type { Root } from 'react-dom/client'
import { createRoot } from 'react-dom/client'
import { afterEach, describe, expect, it, vi } from 'vitest'

import type { AITask } from '~/api/tasks'
import { AITaskStatus, AITaskType } from '~/api/tasks'

import type { PendingAiTasks } from './use-pending-ai-tasks'
import { usePendingAiTasks } from './use-pending-ai-tasks'

let root: Root | undefined
let container: HTMLDivElement | undefined

afterEach(() => {
  act(() => root?.unmount())
  container?.remove()
})

function task(status: AITaskStatus, error?: string): AITask {
  return {
    createdAt: 1,
    error,
    id: 'task-1',
    logs: [],
    payload: {},
    retryCount: 0,
    status,
    type: AITaskType.Summary,
  }
}

async function mount(options: {
  fetchTask: (id: string) => Promise<AITask>
  onSettled: () => void
}) {
  const handle: { current?: PendingAiTasks } = {}
  function Probe() {
    handle.current = usePendingAiTasks({
      fetchTask: options.fetchTask,
      intervalMs: 5,
      onSettled: options.onSettled,
    })
    return null
  }
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  container = document.createElement('div')
  document.body.append(container)
  root = createRoot(container)
  await act(async () => {
    root!.render(
      createElement(QueryClientProvider, { client }, createElement(Probe)),
    )
  })
  return handle
}

async function wait(ms: number) {
  await act(async () => {
    await new Promise((r) => setTimeout(r, ms))
  })
}

describe('usePendingAiTasks', () => {
  it('refreshes once when a tracked task completes and drops its card', async () => {
    const statuses = [
      AITaskStatus.Running,
      AITaskStatus.Running,
      AITaskStatus.Completed,
    ]
    const fetchTask = vi.fn(async () =>
      task(statuses.shift() ?? AITaskStatus.Completed),
    )
    const onSettled = vi.fn()
    const handle = await mount({ fetchTask, onSettled })

    act(() => handle.current!.track('task-1'))
    await wait(10)
    expect(handle.current!.pending).toEqual([
      { status: 'running', taskId: 'task-1' },
    ])

    await wait(80)
    expect(onSettled).toHaveBeenCalledTimes(1)
    expect(handle.current!.pending).toEqual([])
  })

  it('keeps a failed task visible with its error until dismissed', async () => {
    const fetchTask = vi.fn(async () =>
      task(AITaskStatus.Failed, 'model quota exceeded'),
    )
    const onSettled = vi.fn()
    const handle = await mount({ fetchTask, onSettled })

    act(() => handle.current!.track('task-1'))
    await wait(40)
    expect(handle.current!.pending).toEqual([
      { error: 'model quota exceeded', status: 'failed', taskId: 'task-1' },
    ])
    expect(onSettled).not.toHaveBeenCalled()

    act(() => handle.current!.dismiss('task-1'))
    expect(handle.current!.pending).toEqual([])
  })
})
