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
  track: (taskId: string) => void
}

const succeeded = new Set([AITaskStatus.Completed, AITaskStatus.PartialFailed])
const failed = new Set([AITaskStatus.Failed, AITaskStatus.Cancelled])

export function usePendingAiTasks(options: {
  fetchTask?: (taskId: string) => Promise<AITask>
  intervalMs?: number
  onSettled: () => unknown
}): PendingAiTasks {
  const [taskIds, setTaskIds] = useState<string[]>([])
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
    setTaskIds((current) => current.filter((id) => !done.includes(id)))
    void onSettledRef.current()
  }, [statuses])

  const track = useCallback((taskId: string) => {
    settledRef.current.delete(taskId)
    setTaskIds((current) =>
      current.includes(taskId) ? current : [...current, taskId],
    )
  }, [])

  const dismiss = useCallback((taskId: string) => {
    setTaskIds((current) => current.filter((id) => id !== taskId))
  }, [])

  const pending = taskIds.flatMap<PendingAiTask>((taskId, index) => {
    const data = queries[index]?.data
    if (data && succeeded.has(data.status)) return []
    if (data && failed.has(data.status))
      return [{ error: data.error, status: 'failed', taskId }]
    return [{ status: 'running', taskId }]
  })

  return { dismiss, pending, track }
}
