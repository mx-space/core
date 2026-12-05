import { Calendar } from 'lucide-react'

import type { ListAction, ListRowSelectMode } from '~/ui/list-actions'
import {
  buildMenuItemsFromActions,
  ListRow,
  RowActions,
} from '~/ui/list-actions'
import { cn } from '~/utils/cn'

import { formatDateString } from '../../utils/ai'

interface ItemRowProps<TItem> {
  item: TItem
  id: string
  lang: string
  createdAt: string
  preview: string
  selected: boolean
  onSelect: (mode: ListRowSelectMode) => void
  actions: ListAction<TItem>[]
}

export function ItemRow<TItem>(props: ItemRowProps<TItem>) {
  return (
    <ListRow
      as="article"
      className={cn(
        'group block cursor-default border-b border-border px-4 py-3 last:border-b-0',
        'hover:bg-surface-inset',
        'data-popup-open:bg-surface-inset',
        'data-selected:bg-surface-inset data-selected:text-fg data-selected:shadow-[inset_2px_0_0_var(--color-accent)]',
        'focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent/40',
      )}
      dataId={props.id}
      menuItems={() => buildMenuItemsFromActions(props.actions, props.item)}
      onSelect={props.onSelect}
      role="row"
      selected={props.selected}
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <span className="rounded-full bg-info-soft px-2 py-0.5 text-xs font-medium text-info">
            {props.lang.toUpperCase()}
          </span>
          <span className="inline-flex items-center gap-1 text-xs text-fg-subtle">
            <Calendar aria-hidden="true" className="size-3" />
            {formatDateString(props.createdAt)}
          </span>
        </div>
        <RowActions actions={props.actions} target={props.item} />
      </div>
      <p className="mt-1.5 line-clamp-2 text-sm text-fg-muted">
        {props.preview || '-'}
      </p>
    </ListRow>
  )
}
