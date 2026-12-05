import { Trash2 } from 'lucide-react'
import { useMemo } from 'react'

import type { Subscriber } from '~/api/subscribe'
import { useI18n } from '~/i18n'
import type { ListAction } from '~/ui/list-actions'
import {
  buildMenuItemsFromActions,
  ListRow,
  RowActions,
} from '~/ui/list-actions'
import { Checkbox } from '~/ui/primitives/checkbox'
import { cn } from '~/utils/cn'

import { formatDate } from '../utils/format'
import { SubscribeTags } from './SubscribeTags'

export function SubscriberRow(props: {
  onDelete: () => void
  onSelect: (checked: boolean) => void
  selected: boolean
  subscriber: Subscriber
}) {
  const { t } = useI18n()
  const actions = useMemo<ReadonlyArray<ListAction<Subscriber>>>(
    () => [
      {
        danger: true,
        icon: Trash2,
        key: 'delete',
        label: t('subscribe.row.delete'),
        run: () => props.onDelete(),
      },
    ],
    [props.onDelete, t],
  )

  return (
    <ListRow
      className={cn(
        'group relative flex cursor-default items-center gap-4 border-b border-border px-4 py-2.5 transition-colors last:border-b-0',
        'hover:bg-surface-inset data-popup-open:bg-surface-inset',
        props.selected && 'bg-surface-inset',
      )}
      dataId={props.subscriber.id}
      menuItems={() => buildMenuItemsFromActions(actions, props.subscriber)}
      onSelect={() => props.onSelect(!props.selected)}
      selected={props.selected}
    >
      {props.selected ? (
        <span
          aria-hidden="true"
          className="absolute inset-y-0 left-0 w-0.5 bg-accent"
        />
      ) : null}
      <Checkbox
        aria-label={t('subscribe.row.selectAria')}
        checked={props.selected}
        onCheckedChange={props.onSelect}
      />
      <div className="min-w-0 flex-1">
        <div className="truncate text-sm text-fg">{props.subscriber.email}</div>
        <div className="mt-1 sm:hidden">
          <SubscribeTags subscribe={props.subscriber.subscribe} />
        </div>
      </div>
      <div className="hidden shrink-0 sm:block">
        <SubscribeTags subscribe={props.subscriber.subscribe} />
      </div>
      <time
        className="w-24 shrink-0 text-right text-xs tabular-nums text-fg-subtle"
        dateTime={props.subscriber.createdAt}
      >
        {formatDate(props.subscriber.createdAt)}
      </time>
      <RowActions actions={actions} target={props.subscriber} />
    </ListRow>
  )
}
