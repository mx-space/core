import { Archive, Pencil, Pin, Trash2 } from 'lucide-react'
import { describe, expect, it } from 'vitest'

import { buildMenuItemsFromActions } from './buildMenuItemsFromActions'
import { splitRowActions } from './row-actions'
import type { ListAction } from './types'

type Row = { id: string; pinned?: boolean }

const noop = () => {}

const actions: ListAction<Row>[] = [
  { danger: true, icon: Trash2, key: 'delete', label: 'Delete', run: noop },
  { icon: Pencil, key: 'edit', label: 'Edit', run: noop },
  {
    available: ([row]) => !row?.pinned,
    icon: Pin,
    key: 'pin',
    label: 'Pin',
    run: noop,
  },
  { icon: Archive, key: 'archive', label: 'Archive', run: noop },
]

describe('splitRowActions', () => {
  it('shows at most two non-destructive actions inline', () => {
    const { inline } = splitRowActions(actions, { id: '1' })
    expect(inline.map((a) => a.key)).toEqual(['edit', 'pin'])
  })

  it('keeps destructive actions out of the inline set and last in the menu', () => {
    const { inline, menu } = splitRowActions(actions, { id: '1' })
    expect(inline.some((a) => a.danger)).toBe(false)
    expect(menu.map((a) => a.key)).toEqual(['edit', 'pin', 'archive', 'delete'])
  })

  it('skips actions unavailable for the row', () => {
    const { inline, menu } = splitRowActions(actions, {
      id: '1',
      pinned: true,
    })
    expect(inline.map((a) => a.key)).toEqual(['edit', 'archive'])
    expect(menu.map((a) => a.key)).not.toContain('pin')
  })
})

describe('buildMenuItemsFromActions', () => {
  it('puts destructive items last, as the row menu does', () => {
    const items = buildMenuItemsFromActions(actions, { id: '1' })
    expect(items.map((item) => item?.key)).toEqual([
      'edit',
      'pin',
      'archive',
      'delete',
    ])
  })
})
