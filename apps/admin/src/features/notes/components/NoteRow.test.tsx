import { act, createElement } from 'react'
import type { Root } from 'react-dom/client'
import { createRoot } from 'react-dom/client'
import { MemoryRouter } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { captureRowMenus } from '~/features/_shared/components/row-menus.test-utils'
import { I18nProvider } from '~/i18n'
import type { NoteModel } from '~/models/note'
import { closeContextMenu, ContextMenuHost } from '~/ui/overlay/context-menu'

import { buildNoteActions } from './buildNoteActions'
import { NoteRow } from './NoteRow'

vi.mock('~/features/ai/hooks/use-ai-quick-actions', () => ({
  useAiQuickActions: () => [
    { key: 'ai-summary', label: 'AI summary', onClick: () => {} },
  ],
}))

const note = {
  bookmark: false,
  createdAt: '2026-01-01T00:00:00.000Z',
  id: 'n1',
  isPublished: true,
  nid: 12,
  title: 'Diary',
} as unknown as NoteModel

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
          createElement(NoteRow, {
            actions: buildNoteActions(
              { deleteMany: noop, navigateToEdit: noop, openExternal: noop },
              (key) => key,
            ),
            note,
            onMetadataChange: noop,
            onPublishChange: noop,
            onSelect: noop,
            onSelectedChange: noop,
            selected: false,
          }),
          createElement(ContextMenuHost),
        ),
      ),
    )
  })
  return container
}

describe('NoteRow menus', () => {
  it('renders the ⋯ menu from the same item definitions as the context menu', () => {
    const { contextItems, dropdownItems } = captureRowMenus(renderRow())
    expect(contextItems).toContain('AI')
    expect(dropdownItems).toEqual(contextItems)
  })
})
