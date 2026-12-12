import { Check, Mail, X } from 'lucide-react'

import { useI18n } from '~/i18n'
import type { LinkModel } from '~/models/link'
import { LinkState, LinkType } from '~/models/link'
import type { ListAction, ListRowSelectMode } from '~/ui/list-actions'
import {
  buildMenuItemsFromActions,
  ListRow,
  RowActions,
} from '~/ui/list-actions'
import { Badge } from '~/ui/primitives/badge'
import { Button } from '~/ui/primitives/button'
import { Checkbox } from '~/ui/primitives/checkbox'

import type { HealthEntry } from '../types/friends'
import { formatDate } from '../utils/friends'
import { Avatar } from './FriendsPrimitives'

export function FriendRow(props: {
  actions: ReadonlyArray<ListAction<LinkModel>>
  cursor: boolean
  health?: HealthEntry
  link: LinkModel
  onApprove: () => void
  onReject: () => void
  onSelect: (mode: ListRowSelectMode) => void
  onSelectedChange: () => void
  selected: boolean
}) {
  const { t } = useI18n()
  const link = props.link

  return (
    <ListRow
      as="tr"
      className="group align-middle transition-colors hover:bg-surface-inset data-popup-open:bg-surface-inset data-selected:bg-surface-inset"
      cursor={props.cursor}
      dataId={link.id}
      leading={
        <td className="w-px py-3 pl-4 pr-1">
          <Checkbox
            aria-label={t('common.selection.selectItem', { name: link.name })}
            checked={props.selected}
            cursor={props.cursor}
            onCheckedChange={props.onSelectedChange}
          />
        </td>
      }
      menuItems={() => buildMenuItemsFromActions(props.actions, link)}
      onSelect={props.onSelect}
      selected={props.selected}
    >
      <td className="px-4 py-3">
        <div className="flex min-w-0 items-center gap-3">
          <Avatar avatar={link.avatar} name={link.name} />
          <div className="flex min-w-0 max-w-[15rem] flex-col gap-0.5">
            <div className="flex min-w-0 items-center gap-1.5">
              <a
                className="truncate whitespace-nowrap font-medium text-fg hover:underline"
                href={link.url}
                rel="noreferrer"
                target="_blank"
                title={link.name}
              >
                {link.name}
              </a>
              {link.type === LinkType.Collection ? (
                <Badge size="sm" variant="soft">
                  {t('friends.row.typeCollection')}
                </Badge>
              ) : null}
            </div>
            <div className="flex min-w-0 items-center gap-1.5">
              <a
                className="truncate text-xs text-fg-subtle hover:underline"
                href={link.url}
                rel="noreferrer"
                target="_blank"
                title={link.url}
              >
                {link.url}
              </a>
              {props.health ? (
                <span
                  className={[
                    'size-1.5 shrink-0 rounded-full',
                    props.health.message ? 'bg-danger' : 'bg-success',
                  ].join(' ')}
                  title={props.health.message || String(props.health.status)}
                />
              ) : null}
            </div>
          </div>
        </div>
      </td>
      <td className="px-4 py-3 text-fg-muted">
        <span className="line-clamp-2 min-w-[8rem] break-words">
          {link.description || '-'}
        </span>
      </td>
      <td className="px-4 py-3">
        {link.email ? (
          <a
            className="flex min-w-0 max-w-[12rem] items-center gap-1 text-fg-muted hover:underline"
            href={`mailto:${link.email}`}
            title={link.email}
          >
            <Mail aria-hidden="true" className="size-3.5 shrink-0" />
            <span className="truncate">{link.email}</span>
          </a>
        ) : (
          <span className="text-fg-subtle">-</span>
        )}
      </td>
      <td className="w-px whitespace-nowrap px-4 py-3 tabular-nums text-fg-muted">
        {formatDate(link.createdAt)}
      </td>
      <td className="w-px whitespace-nowrap px-4 py-2">
        <div className="flex items-center justify-end gap-1">
          {link.state === LinkState.Audit ? (
            <>
              <Button
                className="h-8 px-2"
                data-testid="friend-approve"
                onClick={props.onApprove}
                type="button"
                variant="subtle"
              >
                <Check aria-hidden="true" className="size-3.5" />
                {t('friends.row.pass')}
              </Button>
              <Button
                className="h-8 px-2"
                data-testid="friend-reject"
                onClick={props.onReject}
                type="button"
                variant="subtle"
              >
                <X aria-hidden="true" className="size-3.5" />
                {t('friends.row.reject')}
              </Button>
            </>
          ) : null}
          <RowActions actions={props.actions} target={link} />
        </div>
      </td>
    </ListRow>
  )
}
