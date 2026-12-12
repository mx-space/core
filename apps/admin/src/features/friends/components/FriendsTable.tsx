import { useI18n } from '~/i18n'
import type { LinkModel } from '~/models/link'
import type { ListAction, ListSelectionAPI } from '~/ui/list-actions'
import { Button } from '~/ui/primitives/button'
import { Checkbox } from '~/ui/primitives/checkbox'
import { Scroll } from '~/ui/primitives/scroll'

import type { HealthMap } from '../types/friends'
import { FriendRow } from './FriendRow'
import { FriendsEmptyRow, FriendsSkeletonRows } from './FriendsPrimitives'

const COLUMNS = [
  { key: 'friends.table.name', className: '' },
  { key: 'friends.table.description', className: '' },
  { key: 'friends.table.email', className: '' },
  { key: 'friends.table.createdAt', className: 'w-px' },
] as const

export function FriendsTable(props: {
  actions: ReadonlyArray<ListAction<LinkModel>>
  health: HealthMap
  isLoading: boolean
  links: LinkModel[]
  onApprove: (link: LinkModel) => void
  onReject: (link: LinkModel) => void
  selection: ListSelectionAPI<LinkModel>
}) {
  const { t } = useI18n()
  const { selection } = props
  const visibleCount = props.links.length
  const allSelected =
    visibleCount > 0 &&
    props.links.every((link) => selection.isSelected(link.id))
  const someSelected = !allSelected && selection.size > 0
  return (
    <Scroll className="flex-1" orientation="both">
      <table className="w-full min-w-[880px] border-collapse text-left text-sm">
        <thead className="sticky top-0 z-10 border-b border-border bg-surface-inset text-xs text-fg-subtle">
          <tr>
            <th className="h-8 w-px pl-4 pr-1">
              <Checkbox
                aria-label={t('common.selection.selectPage')}
                checked={allSelected}
                disabled={visibleCount === 0}
                indeterminate={someSelected}
                onCheckedChange={(checked) =>
                  checked ? selection.selectAll() : selection.clear()
                }
              />
            </th>
            {COLUMNS.map((column) => (
              <th
                className={`h-8 whitespace-nowrap px-4 font-medium ${column.className}`}
                key={column.key}
              >
                {t(column.key)}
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
                cursor={selection.isCursor(link.id)}
                health={props.health[link.id]}
                key={link.id}
                link={link}
                onApprove={() => props.onApprove(link)}
                onReject={() => props.onReject(link)}
                onSelect={(mode) => {
                  if (mode === 'range') selection.selectRange(link.id)
                  else if (mode === 'toggle')
                    selection.toggleWithAnchor(link.id)
                  else selection.setCursor(link.id)
                }}
                onSelectedChange={() => selection.toggleWithAnchor(link.id)}
                selected={selection.isSelected(link.id)}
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
