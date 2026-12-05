import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, createElement } from 'react'
import type { Root } from 'react-dom/client'
import { createRoot } from 'react-dom/client'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { useFileDetail } from './use-file-detail'

type File = { id: string; name: string }

let root: Root | undefined
let container: HTMLDivElement | undefined

afterEach(() => {
  act(() => root?.unmount())
  container?.remove()
})

async function renderDetail(options: {
  cached: File | undefined
  queryFn: () => Promise<File>
}) {
  const seen: { item?: File; loading: boolean }[] = []
  function Probe() {
    seen.push(
      useFileDetail({
        cached: options.cached,
        id: 'f1',
        queryFn: options.queryFn,
        queryKey: ['files', 'reference', 'f1'],
      }),
    )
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
  await act(async () => {
    await new Promise((r) => setTimeout(r, 0))
  })
  return seen
}

describe('useFileDetail', () => {
  it('fetches the item when the list cache does not have it', async () => {
    const queryFn = vi.fn(async () => ({ id: 'f1', name: 'from-api.png' }))
    const seen = await renderDetail({ cached: undefined, queryFn })
    expect(queryFn).toHaveBeenCalledTimes(1)
    expect(seen[0].loading).toBe(true)
    expect(seen.at(-1)).toEqual({
      item: { id: 'f1', name: 'from-api.png' },
      loading: false,
    })
  })

  it('uses the cached item without a request', async () => {
    const queryFn = vi.fn(async () => ({ id: 'f1', name: 'from-api.png' }))
    const seen = await renderDetail({
      cached: { id: 'f1', name: 'cached.png' },
      queryFn,
    })
    expect(queryFn).not.toHaveBeenCalled()
    expect(seen.at(-1)).toEqual({
      item: { id: 'f1', name: 'cached.png' },
      loading: false,
    })
  })
})
