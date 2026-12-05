import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, createElement } from 'react'
import type { Root } from 'react-dom/client'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { I18nProvider } from '~/i18n'
import type { CommentTabCounts } from '~/models/comment'

import { CommentsTabRow, type CommentsTabRowProps } from './CommentsTabRow'

let container: HTMLDivElement
let root: Root

beforeEach(() => {
  container = document.createElement('div')
  document.body.append(container)
  root = createRoot(container)
})

afterEach(() => {
  act(() => {
    root.unmount()
  })
  container.remove()
  document.body.innerHTML = ''
})

const counts: CommentTabCounts = {
  all: 0,
  awaiting: 8,
  junk: 150,
  read: 0,
  unread: 42,
  whispers: 0,
}

function render(overrides: Partial<CommentsTabRowProps> = {}) {
  const props: CommentsTabRowProps = {
    activeTab: 'unread',
    counts,
    onFiltersChange: vi.fn(),
    onSearch: vi.fn(),
    onSearchOpenChange: vi.fn(),
    onSelect: vi.fn(),
    searchOpen: false,
    ...overrides,
  }
  act(() => {
    root.render(
      createElement(
        QueryClientProvider,
        { client: new QueryClient() },
        createElement(I18nProvider, null, createElement(CommentsTabRow, props)),
      ),
    )
  })
  return props
}

function q(id: string): HTMLElement | null {
  return document.querySelector(`[data-testid="${id}"]`) as HTMLElement | null
}

describe('CommentsTabRow tabs', () => {
  it('renders all tabs with appropriate count pills', () => {
    render()

    expect(q('comments-tab-unread')).not.toBeNull()
    expect(q('comments-tab-count-unread')?.textContent).toBe('42')
    expect(q('comments-tab-count-whispers')).toBeNull()
    expect(q('comments-tab-count-junk')?.textContent).toBe('99+')

    const active = q('comments-tab-unread')
    expect(active?.getAttribute('aria-selected')).toBe('true')
    expect(active?.className).toContain('text-fg')
    expect(q('comments-tab-indicator')).not.toBeNull()
    expect(
      q('comments-tab-awaiting')?.querySelector(
        '[data-testid="comments-tab-indicator"]',
      ),
    ).toBeNull()
  })

  it('fires onSelect with the tab key when clicked', () => {
    const props = render()
    act(() => {
      ;(q('comments-tab-awaiting') as HTMLButtonElement).click()
    })
    expect(props.onSelect).toHaveBeenCalledWith('awaiting')
  })

  it('renders inside the page tab row', () => {
    render()
    expect(document.querySelector('[data-page-tab-row]')).not.toBeNull()
  })
})

describe('CommentsTabRow search', () => {
  it('asks to open the search when the search icon is clicked', () => {
    const props = render()
    expect(document.querySelector('input[type="search"]')).toBeNull()
    act(() => {
      ;(q('comments-search-open') as HTMLButtonElement).click()
    })
    expect(props.onSearchOpenChange).toHaveBeenCalledWith(true)
  })

  it('renders the input when the search is open', () => {
    render({ searchOpen: true })
    expect(document.querySelector('input[type="search"]')).not.toBeNull()
  })
})
