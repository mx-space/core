import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, createElement } from 'react'
import type { ReactNode } from 'react'
import type { Root } from 'react-dom/client'
import { createRoot } from 'react-dom/client'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { getCategories } from '~/api/categories'
import { getPosts, patchPost } from '~/api/posts'
import { resetAllCollections } from '~/data/resource/collection'
import { I18nProvider } from '~/i18n'
import type { PostModel } from '~/models/post'
import { closeContextMenu, ContextMenuHost } from '~/ui/overlay/context-menu'

import { PostsRouteViewContent } from './PostsRouteViewContent'

const toasts = vi.hoisted(
  () => [] as Array<{ action?: { label: string; onClick: () => void } }>,
)

vi.mock('sonner', () => ({
  toast: Object.assign(
    (_message: unknown, options: (typeof toasts)[number]) => {
      toasts.push(options)
      return toasts.length
    },
    { dismiss: vi.fn(), error: vi.fn(), success: vi.fn(), warning: vi.fn() },
  ),
}))

vi.mock('~/api/posts', async (importOriginal) => ({
  ...(await importOriginal<typeof import('~/api/posts')>()),
  getPosts: vi.fn(),
  patchPost: vi.fn(),
}))

vi.mock('~/api/categories', async (importOriginal) => ({
  ...(await importOriginal<typeof import('~/api/categories')>()),
  getCategories: vi.fn(),
}))

vi.mock('~/features/ai/hooks/use-ai-quick-actions', () => ({
  useAiQuickActions: () => [],
}))

vi.mock('~/ui/primitives/scroll', () => ({
  Scroll: (props: { children: ReactNode }) =>
    createElement('div', null, props.children),
}))

const post = {
  categoryId: 'c1',
  createdAt: '2026-01-01T00:00:00.000Z',
  id: 'p1',
  isPublished: true,
  pinAt: null,
  slug: 'hello',
  title: 'Hello',
} as unknown as PostModel

let root: Root
let container: HTMLDivElement
let serverPost: PostModel

async function flush() {
  for (let index = 0; index < 6; index += 1) {
    await act(async () => {
      await Promise.resolve()
      await vi.advanceTimersByTimeAsync(0)
    })
  }
}

beforeEach(async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true })
  toasts.length = 0
  serverPost = post
  vi.mocked(getPosts).mockImplementation(
    async () =>
      ({
        data: [serverPost],
        pagination: {
          currentPage: 1,
          hasNextPage: false,
          hasPrevPage: false,
          size: 20,
          total: 1,
          totalPage: 1,
        },
      }) as never,
  )
  vi.mocked(getCategories).mockResolvedValue([] as never)
  vi.mocked(patchPost).mockImplementation(async (_id, patch) => {
    serverPost = { ...serverPost, ...patch } as PostModel
    return serverPost as never
  })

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
        null,
        createElement(
          QueryClientProvider,
          { client: queryClient },
          createElement(
            I18nProvider,
            null,
            createElement(PostsRouteViewContent),
            createElement(ContextMenuHost),
          ),
        ),
      ),
    )
  })
  await flush()
})

afterEach(() => {
  act(() => closeContextMenu())
  act(() => root.unmount())
  container.remove()
  document.body.innerHTML = ''
  resetAllCollections()
  vi.clearAllMocks()
  vi.useRealTimers()
})

function isPinShown() {
  return Boolean(container.querySelector('article svg.lucide-pin'))
}

async function clickPinInContextMenu() {
  act(() => {
    container
      .querySelector('article')!
      .dispatchEvent(
        new MouseEvent('contextmenu', { bubbles: true, cancelable: true }),
      )
  })
  const pinItem = Array.from(
    document.querySelectorAll('[role="menuitemcheckbox"]'),
  ).find((node) => node.textContent?.includes('置顶')) as HTMLElement
  act(() => pinItem.click())
  await flush()
}

describe('posts pin undo', () => {
  it('pins at once and offers 撤销 for 5 s before saving', async () => {
    expect(isPinShown()).toBe(false)
    await clickPinInContextMenu()

    expect(isPinShown()).toBe(true)
    expect(patchPost).not.toHaveBeenCalled()
    expect(toasts.at(-1)?.action?.label).toBe('撤销')

    await act(() => vi.advanceTimersByTimeAsync(5000))
    await flush()
    expect(patchPost).toHaveBeenCalledTimes(1)
    expect(patchPost).toHaveBeenCalledWith('p1', {
      pinAt: expect.any(String),
    })
    expect(isPinShown()).toBe(true)
  })

  it('undo restores the row and never saves', async () => {
    await clickPinInContextMenu()
    expect(isPinShown()).toBe(true)
    expect(toasts.at(-1)?.action?.label).toBe('撤销')

    act(() => toasts.at(-1)!.action!.onClick())
    await flush()
    expect(isPinShown()).toBe(false)

    await act(() => vi.advanceTimersByTimeAsync(10_000))
    await flush()
    expect(patchPost).not.toHaveBeenCalled()
    expect(isPinShown()).toBe(false)
  })
})
