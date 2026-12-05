import { act, createElement } from 'react'
import type { Root } from 'react-dom/client'
import { createRoot } from 'react-dom/client'
import { MemoryRouter } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { captureRowMenus } from '~/features/_shared/components/row-menus.test-utils'
import { I18nProvider } from '~/i18n'
import type { PostModel } from '~/models/post'
import { closeContextMenu, ContextMenuHost } from '~/ui/overlay/context-menu'

import { buildPostActions } from './buildPostActions'
import { PostRow } from './PostRow'

vi.mock('~/features/ai/hooks/use-ai-quick-actions', () => ({
  useAiQuickActions: () => [
    { key: 'ai-summary', label: 'AI summary', onClick: () => {} },
  ],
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

let root: Root | null = null
let container: HTMLDivElement | null = null

afterEach(() => {
  act(() => closeContextMenu())
  act(() => root?.unmount())
  container?.remove()
  document.body.innerHTML = ''
})

function renderRow() {
  container = document.createElement('div')
  document.body.append(container)
  root = createRoot(container)
  const noop = () => {}
  act(() => {
    root!.render(
      createElement(
        MemoryRouter,
        null,
        createElement(
          I18nProvider,
          null,
          createElement(PostRow, {
            actions: buildPostActions(
              { deleteMany: noop, navigateToEdit: noop, openExternal: noop },
              (key) => key,
            ),
            categories: [{ id: 'c1', name: 'Tech' }],
            onCategoryChange: noop,
            onPinToggle: noop,
            onPublishChange: noop,
            onSelect: noop,
            onSelectedChange: noop,
            post,
            selected: false,
          }),
          createElement(ContextMenuHost),
        ),
      ),
    )
  })
  return container
}

describe('PostRow menus', () => {
  it('renders the ⋯ menu from the same item definitions as the context menu', () => {
    const { contextItems, dropdownItems } = captureRowMenus(renderRow())
    expect(contextItems).toContain('置顶')
    expect(dropdownItems).toEqual(contextItems)
  })
})
