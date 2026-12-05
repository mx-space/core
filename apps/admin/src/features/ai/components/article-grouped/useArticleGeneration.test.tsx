import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, createElement } from 'react'
import type { Root } from 'react-dom/client'
import { createRoot } from 'react-dom/client'
import { MemoryRouter } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { AITaskStatus, AITaskType } from '~/api/tasks'
import { I18nProvider } from '~/i18n'

import { useArticleGeneration } from './useArticleGeneration'

vi.mock('~/api/tasks', async (importOriginal) => ({
  ...(await importOriginal<typeof import('~/api/tasks')>()),
  getTask: vi.fn(async (id: string) => ({
    createdAt: 1,
    id,
    logs: [],
    payload: {},
    retryCount: 0,
    status: AITaskStatus.Running,
    type: AITaskType.Summary,
  })),
}))

let root: Root | undefined
let container: HTMLDivElement | undefined

afterEach(() => {
  act(() => root?.unmount())
  container?.remove()
})

type Generation = ReturnType<typeof useArticleGeneration>

function setup(options: {
  invalidate: () => Promise<void>
  runTask: (input: {
    refId: string
  }) => Promise<{ created: boolean; taskId: string }>
}) {
  const handle: { current?: Generation } = {}
  function Probe(props: { refId: string }) {
    handle.current = useArticleGeneration({
      invalidate: options.invalidate,
      refId: props.refId,
      runTask: options.runTask,
    })
    return null
  }
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  container = document.createElement('div')
  document.body.append(container)
  root = createRoot(container)
  const render = (refId: string) =>
    act(() => {
      root!.render(
        createElement(
          QueryClientProvider,
          { client },
          createElement(
            I18nProvider,
            null,
            createElement(MemoryRouter, null, createElement(Probe, { refId })),
          ),
        ),
      )
    })
  return { handle, render }
}

describe('useArticleGeneration', () => {
  it('keeps the generating card on the article that started it', async () => {
    const { handle, render } = setup({
      invalidate: vi.fn(async () => {}),
      runTask: vi.fn(async () => ({ created: true, taskId: 'task-a' })),
    })
    render('article-a')
    await act(async () => {
      await handle.current!.generate({ refId: 'article-a' })
    })
    expect(handle.current!.pending.map((task) => task.taskId)).toEqual([
      'task-a',
    ])

    render('article-b')
    expect(handle.current!.pending).toEqual([])

    render('article-a')
    expect(handle.current!.pending.map((task) => task.taskId)).toEqual([
      'task-a',
    ])
  })

  it('refreshes the article when the server returns no task to follow', async () => {
    const invalidate = vi.fn(async () => {})
    const { handle, render } = setup({
      invalidate,
      runTask: vi.fn(async () => ({ created: false, taskId: '' })),
    })
    render('article-a')
    await act(async () => {
      await handle.current!.generate({ refId: 'article-a' })
    })
    expect(invalidate).toHaveBeenCalledTimes(1)
    expect(handle.current!.pending).toEqual([])
  })
})
