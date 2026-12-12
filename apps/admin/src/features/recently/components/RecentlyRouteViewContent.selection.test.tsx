import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, createElement } from 'react'
import type { ReactNode } from 'react'
import type { Root } from 'react-dom/client'
import { createRoot } from 'react-dom/client'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { deleteRecently, getRecentlyList } from '~/api/recently'
import { resetAllCollections } from '~/data/resource/collection'
import { I18nProvider } from '~/i18n'
import { zhCN } from '~/i18n/resources/zh-CN'

import { RecentlyRouteViewContent } from './RecentlyRouteViewContent'

vi.mock('sonner', () => ({
  toast: Object.assign(vi.fn(), {
    dismiss: vi.fn(),
    error: vi.fn(),
    success: vi.fn(),
    warning: vi.fn(),
  }),
}))

vi.mock('~/api/recently', async (importOriginal) => ({
  ...(await importOriginal<typeof import('~/api/recently')>()),
  deleteRecently: vi.fn(async () => undefined),
  getRecentlyList: vi.fn(),
}))

vi.mock('~/ui/feedback/confirm', () => ({
  confirmDialog: vi.fn(async () => true),
}))

vi.mock('~/ui/primitives/scroll', () => ({
  Scroll: (props: { children: ReactNode }) =>
    createElement('div', null, props.children),
}))

vi.stubGlobal(
  'IntersectionObserver',
  class {
    disconnect() {}
    observe() {}
    unobserve() {}
  },
)

const rows = ['a', 'b'].map((id) => ({
  content: `recently-${id}`,
  createdAt: '2026-12-12T00:00:00.000Z',
  down: 0,
  enrichments: {},
  id,
  ref: null,
  refType: null,
  up: 0,
}))

let root: Root
let container: HTMLDivElement

async function flush() {
  for (let index = 0; index < 6; index += 1) {
    await act(async () => {
      await Promise.resolve()
    })
  }
}

async function click(el: Element | null | undefined) {
  if (!el) throw new Error('element not found')
  await act(async () => {
    ;(el as HTMLElement).click()
  })
  await flush()
}

beforeEach(async () => {
  vi.mocked(getRecentlyList).mockResolvedValue(rows as never)
  container = document.createElement('div')
  document.body.append(container)
  root = createRoot(container)
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, staleTime: Infinity } },
  })
  act(() => {
    root.render(
      createElement(
        MemoryRouter,
        { initialEntries: ['/recently'] },
        createElement(
          QueryClientProvider,
          { client: queryClient },
          createElement(
            I18nProvider,
            null,
            createElement(RecentlyRouteViewContent),
          ),
        ),
      ),
    )
  })
  await flush()
})

afterEach(() => {
  act(() => root.unmount())
  container.remove()
  document.body.innerHTML = ''
  resetAllCollections()
  vi.clearAllMocks()
})

describe('recently bulk delete', () => {
  it('deletes only the checked rows', async () => {
    await click(container.querySelector('[data-id="b"] [role="checkbox"]'))
    await click(
      Array.from(container.querySelectorAll('button')).find(
        (node) =>
          node.textContent?.trim() === zhCN['common.selection.bulkDelete'],
      ),
    )

    expect(vi.mocked(deleteRecently).mock.calls).toEqual([['b']])
  })

  it('selects the whole page and deletes every row', async () => {
    await click(
      container.querySelector(
        `label[aria-label="${zhCN['common.selection.selectPage']}"]`,
      ),
    )
    await click(
      Array.from(container.querySelectorAll('button')).find(
        (node) =>
          node.textContent?.trim() === zhCN['common.selection.bulkDelete'],
      ),
    )

    expect(vi.mocked(deleteRecently).mock.calls).toEqual([['a'], ['b']])
  })
})
