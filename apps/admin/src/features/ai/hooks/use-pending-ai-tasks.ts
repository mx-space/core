import { useQueries } from '@tanstack/react-query'
import { useCallback, useEffect, useRef, useState } from 'react'

import type { AITask } from '~/api/tasks'
import { AITaskStatus, getTask } from '~/api/tasks'

export interface PendingAiTask {
  error?: string
  status: 'failed' | 'running'
  taskId: string
}

export interface PendingAiTasks {
  dismiss: (taskId: string) => void
  pending: PendingAiTask[]
  track: (taskId: string, scope?: string) => void
}

const succeeded = new Set([AITaskStatus.Completed, AITaskStatus.PartialFailed])
const failed = new Set([AITaskStatus.Failed, AITaskStatus.Cancelled])

interface TrackedTask {
  scope: string | undefined
  taskId: string
}

export function usePendingAiTasks(options: {
  fetchTask?: (taskId: string) => Promise<AITask>
  intervalMs?: number
  onSettled: () => unknown
  scope?: string
}): PendingAiTasks {
  const [tracked, setTracked] = useState<TrackedTask[]>([])
  const taskIds = tracked.map((entry) => entry.taskId)
  const scopeRef = useRef(options.scope)
  scopeRef.current = options.scope
  const settledRef = useRef(new Set<string>())
  const onSettledRef = useRef(options.onSettled)
  onSettledRef.current = options.onSettled
  const fetchTask = options.fetchTask ?? getTask
  const intervalMs = options.intervalMs ?? 2000

  const queries = useQueries({
    queries: taskIds.map((taskId) => ({
      gcTime: 0,
      queryFn: () => fetchTask(taskId),
      queryKey: ['ai-pending-task', taskId] as const,
      refetchInterval: (query: { state: { data?: AITask } }) => {
        const status = query.state.data?.status
        return status && (succeeded.has(status) || failed.has(status))
          ? false
          : intervalMs
      },
    })),
  })

  const statuses = queries.map((query) => query.data?.status).join(',')

  useEffect(() => {
    const done: string[] = []
    queries.forEach((query, index) => {
      const status = query.data?.status
      const taskId = taskIds[index]
      if (!status || !succeeded.has(status) || settledRef.current.has(taskId))
        return
      settledRef.current.add(taskId)
      done.push(taskId)
    })
    if (done.length === 0) return
    setTracked((current) =>
      current.filter((entry) => !done.includes(entry.taskId)),
    )
    void onSettledRef.current()
  }, [statuses])

  const track = useCallback(
    (taskId: string, scope: string | undefined = scopeRef.current) => {
      settledRef.current.delete(taskId)
      setTracked((current) =>
        current.some((entry) => entry.taskId === taskId)
          ? current
          : [...current, { scope, taskId }],
      )
    },
    [],
  )

  const dismiss = useCallback((taskId: string) => {
    setTracked((current) => current.filter((entry) => entry.taskId !== taskId))
  }, [])

  const pending = tracked.flatMap<PendingAiTask>(({ scope, taskId }, index) => {
    if (scope !== options.scope) return []
    const data = queries[index]?.data
    if (data && succeeded.has(data.status)) return []
    if (data && failed.has(data.status))
      return [{ error: data.error, status: 'failed', taskId }]
    return [{ status: 'running', taskId }]
  })

  return { dismiss, pending, track }
}
