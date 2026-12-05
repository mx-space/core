import type { SearchDocumentAdminRow } from '~/api/search-index'
import { useI18n } from '~/i18n'
import type { ListAction } from '~/ui/list-actions'
import {
  buildMenuItemsFromActions,
  ListRow,
  RowActions,
} from '~/ui/list-actions'
import { cn } from '~/utils/cn'

import { formatRelativeDate } from '../utils/format'
import { RefTypeBadge } from './RefTypeBadge'
import { SmallBadge } from './SmallBadge'

export function SearchIndexRow(props: {
  actions: ListAction<SearchDocumentAdminRow>[]
  onSelect: () => void
  row: SearchDocumentAdminRow
  selected: boolean
}) {
  const { t } = useI18n()
  const row = props.row

  return (
    <ListRow
      ariaCurrent={props.selected}
      className={cn(
        'group flex w-full cursor-pointer items-start gap-3 border-b border-border px-4 py-3 text-left transition-colors last:border-b-0',
        props.selected
          ? 'bg-surface-inset shadow-[inset_2px_0_0_var(--color-accent)]'
          : 'hover:bg-surface-inset data-popup-open:bg-surface-inset',
      )}
      dataId={row.id}
      menuItems={() => buildMenuItemsFromActions(props.actions, row)}
      onSelect={props.onSelect}
      role="option"
      selected={props.selected}
    >
      <div className="flex min-w-0 flex-1 flex-col gap-1.5">
        <div className="flex flex-wrap items-center gap-1.5">
          <RefTypeBadge refType={row.refType} />
          {row.lang ? <SmallBadge>{row.lang}</SmallBadge> : null}
          {!row.isPublished ? (
            <SmallBadge tone="warning">
              {t('searchIndex.row.unpublished')}
            </SmallBadge>
          ) : null}
          {row.hasPassword ? (
            <SmallBadge>{t('searchIndex.row.password')}</SmallBadge>
          ) : null}
        </div>
        <h3 className="truncate text-sm font-medium text-fg">
          {row.title || (
            <span className="text-fg-subtle">
              {t('searchIndex.row.untitled')}
            </span>
          )}
        </h3>
        <div className="text-xs tabular-nums text-fg-subtle">
          {t('searchIndex.row.titleBodySummary', {
            bodyLen: row.bodyLength,
            titleLen: row.titleLength,
          })}
        </div>
      </div>
      <div className="flex shrink-0 flex-col items-end gap-1">
        <span className="text-xs text-fg-muted">
          {formatRelativeDate(row.modifiedAt, t)}
        </span>
        <RowActions actions={props.actions} target={row} />
      </div>
    </ListRow>
  )
}
