import { Check, Mail, X } from 'lucide-react'

import { useI18n } from '~/i18n'
import type { LinkModel } from '~/models/link'
import { LinkState, LinkType } from '~/models/link'
import type { ListAction } from '~/ui/list-actions'
import { buildMenuItemsFromActions, RowActions } from '~/ui/list-actions'
import { ContextMenuTrigger } from '~/ui/overlay/context-menu'
import { Button } from '~/ui/primitives/button'

import type { HealthEntry } from '../types/friends'
import { formatDate } from '../utils/friends'
import { Avatar } from './FriendsPrimitives'

export function FriendRow(props: {
  actions: ReadonlyArray<ListAction<LinkModel>>
  health?: HealthEntry
  link: LinkModel
  onApprove: () => void
  onReject: () => void
}) {
  const { t } = useI18n()

  return (
    <ContextMenuTrigger
      items={() => buildMenuItemsFromActions(props.actions, props.link)}
    >
      <tr className="group align-middle transition-colors hover:bg-surface-inset data-popup-open:bg-surface-inset">
        <td className="px-4 py-3">
          <div className="flex items-center gap-3">
            <Avatar avatar={props.link.avatar} name={props.link.name} />
            <a
              className="font-medium text-fg hover:underline"
              href={props.link.url}
              rel="noreferrer"
              target="_blank"
            >
              {props.link.name}
            </a>
          </div>
        </td>
        <td className="max-w-[18rem] px-4 py-3 text-fg-muted">
          <span className="line-clamp-2">{props.link.description || '-'}</span>
        </td>
        <td className="max-w-[18rem] px-4 py-3">
          <div className="flex min-w-0 items-center gap-2">
            <a
              className="truncate text-fg-muted hover:underline"
              href={props.link.url}
              rel="noreferrer"
              target="_blank"
            >
              {props.link.url}
            </a>
            {props.health ? (
              <span
                className={[
                  'size-2 shrink-0 rounded-full',
                  props.health.message ? 'bg-danger' : 'bg-success',
                ].join(' ')}
                title={props.health.message || String(props.health.status)}
              />
            ) : null}
          </div>
        </td>
        <td className="px-4 py-3 text-fg-muted">
          {props.link.type === LinkType.Collection
            ? t('friends.row.typeCollection')
            : t('friends.row.typeFriend')}
        </td>
        <td className="px-4 py-3">
          {props.link.email ? (
            <a
              className="inline-flex items-center gap-1 text-fg-muted hover:underline"
              href={`mailto:${props.link.email}`}
            >
              <Mail aria-hidden="true" className="size-3.5" />
              {props.link.email}
            </a>
          ) : (
            <span className="text-fg-subtle">-</span>
          )}
        </td>
        <td className="whitespace-nowrap px-4 py-3 text-fg-muted">
          {formatDate(props.link.createdAt)}
        </td>
        <td className="px-4 py-2">
          <div className="flex items-center justify-end gap-1">
            {props.link.state === LinkState.Audit ? (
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
            <RowActions actions={props.actions} target={props.link} />
          </div>
        </td>
      </tr>
    </ContextMenuTrigger>
  )
}
