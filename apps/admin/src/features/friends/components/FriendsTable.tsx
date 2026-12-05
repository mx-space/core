import { useI18n } from '~/i18n'
import type { LinkModel } from '~/models/link'
import type { ListAction } from '~/ui/list-actions'
import { Button } from '~/ui/primitives/button'
import { Scroll } from '~/ui/primitives/scroll'

import type { HealthMap } from '../types/friends'
import { FriendRow } from './FriendRow'
import { FriendsEmptyRow, FriendsSkeletonRows } from './FriendsPrimitives'

const COLUMNS = [
  'friends.table.name',
  'friends.table.description',
  'friends.table.url',
  'friends.table.type',
  'friends.table.email',
  'friends.table.createdAt',
] as const

export function FriendsTable(props: {
  actions: ReadonlyArray<ListAction<LinkModel>>
  health: HealthMap
  isLoading: boolean
  links: LinkModel[]
  onApprove: (link: LinkModel) => void
  onReject: (link: LinkModel) => void
}) {
  const { t } = useI18n()
  return (
    <Scroll className="flex-1" orientation="both">
      <table className="w-full min-w-[920px] border-collapse text-left text-sm">
        <thead className="sticky top-0 z-10 border-b border-border bg-surface-inset text-xs text-fg-subtle">
          <tr>
            {COLUMNS.map((key) => (
              <th className="h-8 px-4 font-medium" key={key}>
                {t(key)}
              </th>
            ))}
            <th className="h-8 px-4 text-right font-medium">
              <span className="sr-only">{t('friends.table.actions')}</span>
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border">
          {props.isLoading && props.links.length === 0 ? (
            <FriendsSkeletonRows />
          ) : props.links.length === 0 ? (
            <FriendsEmptyRow />
          ) : (
            props.links.map((link) => (
              <FriendRow
                actions={props.actions}
                health={props.health[link.id]}
                key={link.id}
                link={link}
                onApprove={() => props.onApprove(link)}
                onReject={() => props.onReject(link)}
              />
            ))
          )}
        </tbody>
      </table>
    </Scroll>
  )
}

export function FriendsPagination(props: {
  onPageChange: (page: number | ((current: number) => number)) => void
  page: number
  totalPages: number
}) {
  const { t } = useI18n()
  return (
    <div className="flex shrink-0 items-center justify-end gap-2 border-t border-border px-4 py-2 text-sm text-fg-subtle">
      <Button
        className="h-8"
        disabled={props.page <= 1}
        onClick={() =>
          props.onPageChange((current) => Math.max(1, current - 1))
        }
        type="button"
        variant="subtle"
      >
        {t('common.pagination.previousPage')}
      </Button>
      <span className="tabular-nums">
        {props.page} / {props.totalPages}
      </span>
      <Button
        className="h-8"
        disabled={props.page >= props.totalPages}
        onClick={() =>
          props.onPageChange((current) =>
            Math.min(props.totalPages, current + 1),
          )
        }
        type="button"
        variant="subtle"
      >
        {t('common.pagination.nextPage')}
      </Button>
    </div>
  )
}
