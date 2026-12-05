import { Hash } from 'lucide-react'

import { useI18n } from '~/i18n'
import type { TopicModel } from '~/models/topic'
import type { ListAction, ListRowSelectMode } from '~/ui/list-actions'
import {
  buildMenuItemsFromActions,
  ListRow,
  RowActions,
} from '~/ui/list-actions'
import { Checkbox } from '~/ui/primitives/checkbox'
import { cn } from '~/utils/cn'

import { TopicAvatar } from './TopicAvatar'

export function TopicRow(props: {
  actions: ReadonlyArray<ListAction<TopicModel>>
  checked: boolean
  cursor?: boolean
  isDetailTarget: boolean
  onCheck: (id: string, checked: boolean) => void
  onSelect: (mode: ListRowSelectMode) => void
  selected: boolean
  topic: TopicModel
}) {
  const { t } = useI18n()
  const menuItems = () => buildMenuItemsFromActions(props.actions, props.topic)

  return (
    <ListRow
      as="article"
      ariaCurrent={props.isDetailTarget}
      className={cn(
        'group grid cursor-default grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 border-b border-border px-4 py-3 last:border-b-0',
        'hover:bg-surface-inset',
        'data-popup-open:bg-surface-inset',
        'aria-[current=true]:bg-surface-inset aria-[current=true]:shadow-[inset_2px_0_0_var(--color-accent)]',
        'data-selected:bg-accent-soft data-selected:hover:bg-accent-soft',
        'focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent/40',
      )}
      cursor={props.cursor}
      dataId={props.topic.id}
      leading={
        <Checkbox
          aria-label={t('topics.list.checkboxAria', { name: props.topic.name })}
          checked={props.checked}
          cursor={props.cursor}
          onCheckedChange={(checked) => props.onCheck(props.topic.id, checked)}
        />
      }
      menuItems={menuItems}
      onSelect={props.onSelect}
      role="row"
      selected={props.selected}
    >
      <div className="flex min-w-0 items-center gap-3">
        <TopicAvatar topic={props.topic} />
        <div className="min-w-0 flex-1">
          <h3 className="truncate text-sm font-medium text-fg">
            {props.topic.name}
          </h3>
          <p className="mt-0.5 inline-flex max-w-full items-center gap-1 truncate font-mono text-xs text-fg-subtle">
            <Hash aria-hidden="true" className="size-3 shrink-0" />
            {props.topic.slug}
          </p>
        </div>
      </div>
      <RowActions actions={props.actions} target={props.topic} />
    </ListRow>
  )
}
