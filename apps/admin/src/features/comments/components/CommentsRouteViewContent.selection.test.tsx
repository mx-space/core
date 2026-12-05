import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, createElement } from 'react'
import type { Root } from 'react-dom/client'
import { createRoot } from 'react-dom/client'
import { MemoryRouter, Route, Routes } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import {
  batchUpdateCommentState,
  getComments,
  getCommentSourceCandidates,
  getCommentTabCounts,
  updateCommentState,
} from '~/api/comments'
import { I18nProvider } from '~/i18n'
import { enUS } from '~/i18n/resources/en-US'
import { zhCN } from '~/i18n/resources/zh-CN'
import type {
  CommentModel,
  CommentsResponse,
  CommentTabCounts,
} from '~/models/comment'
import { CommentState } from '~/models/comment'
import type { ToastUndoOptions } from '~/ui/feedback/toast-undo'
import { toastUndo } from '~/ui/feedback/toast-undo'
import { KeyboardShortcutsProvider } from '~/ui/keyboard-shortcut-overlay'

import { CommentsRouteViewContent } from './CommentsRouteViewContent'

vi.mock('~/api/comments', () => ({
  batchDeleteComments: vi.fn(),
  batchUpdateCommentState: vi.fn(async () => undefined),
  deleteComment: vi.fn(),
  getAuthorActivity: vi.fn(),
  getCommentSourceCandidates: vi.fn(async () => ({ data: [] })),
  getCommentTabCounts: vi.fn(),
  getCommentThread: vi.fn(),
  getComments: vi.fn(),
  replyComment: vi.fn(),
  updateCommentState: vi.fn(async () => undefined),
}))

vi.mock('~/ui/feedback/toast-undo', () => ({
  toastUndo: vi.fn(() => ({ flush: vi.fn(), undo: vi.fn() })),
}))

vi.mock('~/ui/layout/master-detail-shell', () => ({
  MasterDetailShell: (props: {
    empty?: React.ReactNode
    header?: React.ReactNode
    list: React.ReactNode
  }) =>
    createElement(
      'div',
      { 'data-testid': 'shell' },
      props.header,
      props.empty ?? props.list,
    ),
}))

vi.mock('~/ui/layout/mobile-header-affordance', () => ({
  MobileHeaderAffordance: () => null,
}))

vi.mock('~/ui/focus-scope', async () => {
  const actual: any = await vi.importActual('~/ui/focus-scope')
  return {
    ...actual,
    FocusScope: (props: { children: React.ReactNode; className?: string }) =>
      createElement('div', { className: props.className }, props.children),
  }
})

vi.mock('~/ui/feedback/confirm', () => ({
  confirmDialog: vi.fn(async () => true),
}))

const tabCounts: CommentTabCounts = {
  all: 100,
  awaiting: 8,
  junk: 3,
  read: 30,
  unread: 45,
  whispers: 2,
}

function makeComment(id: string): CommentModel {
  return {
    author: 'Alice',
    createdAt: '2026-06-01T12:00:00.000Z',
    id,
    ip: '1.2.3.4',
    ref: { id: 'post-1', title: 'Post One' },
    refType: 'post',
    state: CommentState.Unread,
    text: `Body of ${id}`,
  }
}

function page(ids: string[], total: number): CommentsResponse {
  return {
    data: ids.map(makeComment),
    pagination: {
      currentPage: 1,
      hasNextPage: total > ids.length,
      hasPrevPage: false,
      page: 1,
      size: 20,
      total,
      totalPages: Math.max(1, Math.ceil(total / 20)),
    } as CommentsResponse['pagination'],
  }
}

let root: Root
let container: HTMLDivElement

function renderRoute(initialEntry: string) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, staleTime: Infinity } },
  })
  act(() => {
    root.render(
      createElement(
        QueryClientProvider,
        { client: queryClient },
        createElement(
          I18nProvider,
          null,
          createElement(
            KeyboardShortcutsProvider,
            null,
            createElement(
              MemoryRouter,
              { initialEntries: [initialEntry] },
              createElement(
                Routes,
                null,
                createElement(Route, {
                  element: createElement(CommentsRouteViewContent),
                  path: '/comments',
                }),
                createElement(Route, {
                  element: createElement(CommentsRouteViewContent),
                  path: '/comments/:id',
                }),
              ),
            ),
          ),
        ),
      ),
    )
  })
}

async function flush() {
  for (let i = 0; i < 10; i++) {
    await act(async () => {
      await new Promise<void>((resolve) => setTimeout(resolve, 0))
    })
  }
}

function q(id: string) {
  return document.querySelector(`[data-testid="${id}"]`) as HTMLElement | null
}

function rowIds() {
  return Array.from(
    document.querySelectorAll('[data-scope-item="row"][data-id]'),
  ).map((el) => el.getAttribute('data-id'))
}

async function click(el: HTMLElement | null) {
  if (!el) throw new Error('element not found')
  act(() => {
    el.click()
  })
  await flush()
}

function checkRow(id: string) {
  return click(
    document.querySelector(
      `[data-id="${id}"] input[type="checkbox"], [data-id="${id}"] [role="checkbox"]`,
    ),
  )
}

function rowButton(
  id: string,
  key: 'comments.action.markJunk' | 'comments.action.markRead',
) {
  const labels = new Set([zhCN[key], enUS[key]])
  const buttons = document.querySelectorAll<HTMLElement>(
    `[data-id="${id}"] [data-row-actions] button`,
  )
  return (
    Array.from(buttons).find((b) =>
      labels.has(b.getAttribute('aria-label') ?? ''),
    ) ?? null
  )
}

function lastUndo(): ToastUndoOptions {
  const calls = vi.mocked(toastUndo).mock.calls
  const options = calls.at(-1)?.[0]
  if (!options) throw new Error('toastUndo was not called')
  return options
}

beforeEach(() => {
  container = document.createElement('div')
  document.body.append(container)
  root = createRoot(container)
  vi.mocked(getCommentTabCounts).mockResolvedValue(tabCounts)
  vi.mocked(getCommentSourceCandidates).mockResolvedValue({ data: [] })
  vi.mocked(getComments).mockImplementation(async (params) =>
    params.refId ? page([], 0) : page(['c1', 'c2', 'c3'], 45),
  )
})

afterEach(() => {
  act(() => {
    root.unmount()
  })
  container.remove()
  document.body.innerHTML = ''
  vi.clearAllMocks()
})

describe('filter changes reset the selection', () => {
  it('clearing the author chip exits select-all mode and clears the selection', async () => {
    renderRoute('/comments?tab=unread&author=Alice')
    await flush()
    await checkRow('c1')
    await click(q('comments-select-across-pages'))
    expect(q('comments-selection-pill')?.textContent).toContain('45')

    await click(
      document.querySelector('[data-testid="comments-author-chip"] button'),
    )

    expect(q('comments-author-chip')).toBeNull()
    expect(q('comments-selection-bar')).toBeNull()
  })

  it('clearing filters from the empty state leaves nothing selected', async () => {
    renderRoute('/comments?tab=unread&author=Alice')
    await flush()
    await checkRow('c1')
    await click(q('comments-row-source'))
    const clearButton = Array.from(
      document.querySelectorAll<HTMLElement>('button'),
    ).find((b) =>
      [
        zhCN['comments.empty.filtered.action'],
        enUS['comments.empty.filtered.action'],
      ].includes(b.textContent ?? ''),
    )

    await click(clearButton ?? null)

    expect(rowIds()).toEqual(['c1', 'c2', 'c3'])
    expect(q('comments-selection-bar')).toBeNull()
  })
})

describe('reversible state changes go through an undo toast', () => {
  it('marking one row as junk hides it and waits for the toast before sending', async () => {
    renderRoute('/comments?tab=unread')
    await flush()

    await click(rowButton('c1', 'comments.action.markJunk'))

    expect(toastUndo).toHaveBeenCalledTimes(1)
    expect(updateCommentState).not.toHaveBeenCalled()
    expect(rowIds()).toEqual(['c2', 'c3'])

    await act(async () => {
      await lastUndo().commit()
    })
    expect(updateCommentState).toHaveBeenCalledWith('c1', CommentState.Junk)
  })

  it('undoing a single mark-read restores the row without a request', async () => {
    renderRoute('/comments?tab=unread')
    await flush()

    await click(rowButton('c2', 'comments.action.markRead'))
    expect(rowIds()).toEqual(['c1', 'c3'])

    act(() => {
      lastUndo().onUndo?.()
    })
    await flush()

    expect(rowIds()).toEqual(['c1', 'c2', 'c3'])
    expect(updateCommentState).not.toHaveBeenCalled()
  })

  it('batch mark-read defers the request and undo restores rows and selection', async () => {
    renderRoute('/comments?tab=unread')
    await flush()
    await checkRow('c1')
    await checkRow('c2')

    await click(q('comments-bulk-mark-read'))

    expect(toastUndo).toHaveBeenCalledTimes(1)
    expect(batchUpdateCommentState).not.toHaveBeenCalled()
    expect(rowIds()).toEqual(['c3'])
    expect(q('comments-selection-bar')).toBeNull()

    act(() => {
      lastUndo().onUndo?.()
    })
    await flush()

    expect(rowIds()).toEqual(['c1', 'c2', 'c3'])
    expect(q('comments-selection-pill')?.textContent).toContain('2')
    expect(batchUpdateCommentState).not.toHaveBeenCalled()
  })

  it('batch mark-junk commits the selected ids once the toast expires', async () => {
    renderRoute('/comments?tab=unread')
    await flush()
    await checkRow('c1')
    await checkRow('c3')

    await click(q('comments-bulk-mark-junk'))
    await act(async () => {
      await lastUndo().commit()
    })

    expect(batchUpdateCommentState).toHaveBeenCalledWith({
      ids: ['c1', 'c3'],
      state: CommentState.Junk,
    })
  })

  it('select-all mark-junk commits the scope captured when the action fired', async () => {
    renderRoute('/comments?tab=unread&author=Alice')
    await flush()
    await checkRow('c1')
    await click(q('comments-select-across-pages'))

    await click(q('comments-bulk-mark-junk'))
    expect(rowIds()).toEqual([])

    await act(async () => {
      await lastUndo().commit()
    })
    expect(batchUpdateCommentState).toHaveBeenCalledWith({
      all: true,
      author: 'Alice',
      state: CommentState.Junk,
      tab: 'unread',
    })
  })
})
