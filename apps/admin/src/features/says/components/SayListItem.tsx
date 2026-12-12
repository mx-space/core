import { Quote, User } from 'lucide-react'

import { useI18n } from '~/i18n'
import type { SayModel } from '~/models/say'
import type { ListAction, ListRowSelectMode } from '~/ui/list-actions'
import {
  buildMenuItemsFromActions,
  ListRow,
  RowActions,
} from '~/ui/list-actions'
import { Checkbox } from '~/ui/primitives/checkbox'

import { formatSayDate } from '../utils/format'

export function SayListItem(props: {
  actions: ReadonlyArray<ListAction<SayModel>>
  cursor: boolean
  onSelect: (mode: ListRowSelectMode) => void
  onSelectedChange: () => void
  say: SayModel
  selected: boolean
}) {
  const { t } = useI18n()
  return (
    <ListRow
      className="group flex gap-3 border-b border-border px-4 py-4 transition-colors last:border-b-0 hover:bg-surface-inset data-popup-open:bg-surface-inset data-selected:bg-surface-inset"
      cursor={props.cursor}
      dataId={props.say.id}
      leading={
        <Checkbox
          aria-label={t('common.selection.selectItem', {
            name: props.say.text.slice(0, 24),
          })}
          checked={props.selected}
          className="mt-1"
          cursor={props.cursor}
          onCheckedChange={props.onSelectedChange}
        />
      }
      menuItems={() => buildMenuItemsFromActions(props.actions, props.say)}
      onSelect={props.onSelect}
      selected={props.selected}
    >
      <Quote
        aria-hidden="true"
        className="mt-0.5 size-5 shrink-0 text-fg-subtle"
      />
      <div className="min-w-0 flex-1">
        <p className="text-base leading-relaxed text-fg">{props.say.text}</p>
        <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-fg-muted">
          {props.say.author ? (
            <span className="flex items-center gap-1">
              <User aria-hidden="true" className="size-3.5" />
              {props.say.author}
            </span>
          ) : null}
          {props.say.source ? (
            <span className="text-fg-subtle">-- {props.say.source}</span>
          ) : null}
          {props.say.createdAt ? (
            <time className="text-fg-subtle" dateTime={props.say.createdAt}>
              {formatSayDate(props.say.createdAt)}
            </time>
          ) : null}
        </div>
      </div>
      <RowActions
        actions={props.actions}
        className="self-start"
        target={props.say}
      />
    </ListRow>
  )
}
