import type { ReactNode } from 'react'
import { Link } from 'react-router'

import { ListRow } from '~/ui/list-actions'
import type { ContextMenuItem } from '~/ui/overlay/context-menu'
import { Badge } from '~/ui/primitives/badge'
import { Checkbox } from '~/ui/primitives/checkbox'
import { cn } from '~/utils/cn'

export type ContentEntrySelectMode = 'single' | 'toggle' | 'range'

export interface ContentEntryListItemProps {
  actions: ReactNode
  checkboxLabel?: string
  className?: string
  cursor?: boolean
  dataId?: string
  leading?: ReactNode
  menuItems: ContextMenuItem[] | (() => ContextMenuItem[])
  meta?: ReactNode
  onSelect?: (mode: ContentEntrySelectMode) => void
  onSelectedChange?: (checked: boolean) => void
  selected?: boolean
  status?: ReactNode
  title: ReactNode
  titleTo: string
  trailingFooter?: ReactNode
}

export function ContentEntryListItem(props: ContentEntryListItemProps) {
  const selectable = Boolean(props.checkboxLabel && props.onSelectedChange)
  const handleSelectedChange = props.onSelectedChange ?? (() => {})

  return (
    <ListRow
      as="article"
      className={cn(
        'group grid cursor-default gap-x-3 gap-y-1.5 px-4 py-3',
        selectable
          ? 'grid-cols-[auto_minmax(0,1fr)_auto]'
          : 'grid-cols-[minmax(0,1fr)_auto]',
        'hover:bg-surface-inset',
        'data-popup-open:bg-surface-inset',
        'data-selected:bg-surface-inset data-selected:shadow-[inset_2px_0_0_var(--color-accent)]',
        'focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent/40',
        props.className,
      )}
      cursor={props.cursor}
      dataId={props.dataId ?? ''}
      leading={
        selectable ? (
          <Checkbox
            aria-label={props.checkboxLabel}
            checked={props.selected ?? false}
            className="mt-0.5"
            cursor={props.cursor}
            onCheckedChange={handleSelectedChange}
          />
        ) : null
      }
      menuItems={props.menuItems}
      onSelect={props.onSelect}
      selected={props.selected}
    >
      <div className="min-w-0">
        <div className="flex min-w-0 items-center gap-2">
          {props.leading}
          <Link
            className="outline-hidden min-w-0 truncate text-sm font-medium text-fg hover:text-fg-muted focus-visible:ring-[3px] focus-visible:ring-accent/15"
            to={props.titleTo}
          >
            {props.title}
          </Link>
          {props.status}
        </div>
        {props.meta ? (
          <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-fg-subtle">
            {props.meta}
          </div>
        ) : null}
      </div>

      <div
        className={cn(
          'row-start-1 flex shrink-0 flex-col items-end gap-1 self-start',
          selectable ? 'col-start-3' : 'col-start-2',
        )}
      >
        {props.actions}
        {props.trailingFooter ? (
          <div className="text-xs text-fg-subtle tabular-nums">
            {props.trailingFooter}
          </div>
        ) : null}
      </div>
    </ListRow>
  )
}

export function ContentListStatusBadge(props: {
  active: boolean
  children: ReactNode
}) {
  return (
    <Badge size="sm" tone={props.active ? 'success' : 'neutral'} variant="soft">
      {props.children}
    </Badge>
  )
}
