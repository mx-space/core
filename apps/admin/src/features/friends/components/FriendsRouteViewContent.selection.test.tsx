import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, createElement } from 'react'
import type { ReactNode } from 'react'
import type { Root } from 'react-dom/client'
import { createRoot } from 'react-dom/client'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import {
  auditLinkWithReason,
  deleteLink,
  getLinks,
  getLinkStateCount,
  updateLinkState,
} from '~/api/links'
import { resetAllCollections } from '~/data/resource/collection'
import { I18nProvider } from '~/i18n'
import { zhCN } from '~/i18n/resources/zh-CN'
import type { LinkModel } from '~/models/link'
import { LinkState, LinkType } from '~/models/link'
import { present } from '~/ui/feedback/modal-imperative'

import { FriendsRouteViewContent } from './FriendsRouteViewContent'

vi.mock('sonner', () => ({
  toast: Object.assign(vi.fn(), {
    dismiss: vi.fn(),
    error: vi.fn(),
    success: vi.fn(),
    warning: vi.fn(),
  }),
}))

vi.mock('~/api/links', async (importOriginal) => ({
  ...(await importOriginal<typeof import('~/api/links')>()),
  auditLinkWithReason: vi.fn(async () => undefined),
  auditPassLink: vi.fn(),
  deleteLink: vi.fn(async () => undefined),
  getLinks: vi.fn(),
  getLinkStateCount: vi.fn(),
  updateLinkState: vi.fn(async () => undefined),
}))

vi.mock('~/ui/feedback/confirm', () => ({
  confirmDialog: vi.fn(async () => true),
}))

vi.mock('~/ui/feedback/modal-imperative', async (importOriginal) => ({
  ...(await importOriginal<typeof import('~/ui/feedback/modal-imperative')>()),
  present: vi.fn(() => Promise.resolve(false)),
}))

vi.mock('~/ui/primitives/scroll', () => ({
  Scroll: (props: { children: ReactNode }) =>
    createElement('div', null, props.children),
}))

function pendingLink(id: string): LinkModel {
  return {
    avatar: '',
    createdAt: '2026-12-12T00:00:00.000Z',
    description: 'bulk probe',
    email: `${id}@example.com`,
    hide: false,
    id,
    name: `name-${id}`,
    state: LinkState.Audit,
    type: LinkType.Friend,
    url: `https://${id}.example`,
  }
}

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

function tabRowButton(label: string) {
  return Array.from(
    container.querySelectorAll('[data-page-tab-row] button'),
  ).find((node) => node.textContent?.trim() === label)
}

const selectPage = () =>
  container.querySelector(
    `[role="checkbox"][aria-label="${zhCN['common.selection.selectPage']}"]`,
  )

beforeEach(async () => {
  vi.mocked(getLinks).mockResolvedValue({
    data: [pendingLink('l1'), pendingLink('l2')],
    pagination: {
      currentPage: 1,
      hasNextPage: false,
      hasPrevPage: false,
      size: 50,
      total: 2,
      totalPage: 1,
    },
  } as never)
  vi.mocked(getLinkStateCount).mockResolvedValue({
    audit: 2,
    banned: 0,
    collection: 0,
    friends: 0,
    outdate: 0,
    reject: 0,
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
        { initialEntries: [`/friends?state=${LinkState.Audit}`] },
        createElement(
          QueryClientProvider,
          { client: queryClient },
          createElement(
            I18nProvider,
            null,
            createElement(FriendsRouteViewContent),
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

describe('friends bulk selection', () => {
  it('rejects every selected pending link without sending email', async () => {
    await click(selectPage())
    await click(tabRowButton(zhCN['friends.row.rejectSilently']))

    expect(vi.mocked(updateLinkState).mock.calls).toEqual([
      ['l1', LinkState.Reject],
      ['l2', LinkState.Reject],
    ])
    expect(auditLinkWithReason).not.toHaveBeenCalled()
  })

  it('opens the reason dialog with only the checked links', async () => {
    await click(container.querySelector('[data-id="l2"] [role="checkbox"]'))
    await click(tabRowButton(zhCN['friends.row.reject']))

    const props = vi.mocked(present).mock.calls.at(-1)?.[1] as {
      initialState: LinkState
      links: LinkModel[]
    }
    expect(props.initialState).toBe(LinkState.Reject)
    expect(props.links.map((link) => link.id)).toEqual(['l2'])
  })

  it('removes every selected link after confirmation', async () => {
    await click(selectPage())
    await click(tabRowButton(zhCN['friends.row.remove']))

    expect(vi.mocked(deleteLink).mock.calls).toEqual([['l1'], ['l2']])
  })
})
