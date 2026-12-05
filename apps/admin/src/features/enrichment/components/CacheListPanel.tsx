import { useI18n } from '~/i18n'
import type { EnrichmentRow } from '~/models/enrichment'
import { CompactPagination } from '~/ui/data/compact-pagination'
import type { ListAction } from '~/ui/list-actions'
import {
  buildMenuItemsFromActions,
  ListRow,
  RowActions,
} from '~/ui/list-actions'
import { Scroll } from '~/ui/primitives/scroll'
import { cn } from '~/utils/cn'
import { relativeTimeFromNow } from '~/utils/time'

import type { CacheFilterMode } from '../types/enrichment'
import { ListEmpty, ListLoading, ProviderBadge } from './EnrichmentPrimitives'

export function CacheListPanel(props: {
  actions: ListAction<EnrichmentRow>[]
  filterMode: CacheFilterMode
  loading: boolean
  onPageChange: (page: number) => void
  onPageSizeChange: (size: number) => void
  onSelect: (row: EnrichmentRow) => void
  page: number
  pageCount: number
  pageSize: number
  rows: EnrichmentRow[]
  selectedId: null | string
}) {
  const { t } = useI18n()
  return (
    <div className="flex h-full min-h-0 flex-col">
      <Scroll className="flex-1">
        {props.loading && props.rows.length === 0 ? (
          <ListLoading />
        ) : props.rows.length === 0 ? (
          <ListEmpty
            label={
              props.filterMode === 'failed'
                ? t('enrichment.cache.emptyFailed')
                : t('enrichment.cache.emptyAll')
            }
          />
        ) : (
          props.rows.map((row) => (
            <CacheRow
              actions={props.actions}
              key={row.id}
              onSelect={() => props.onSelect(row)}
              row={row}
              selected={props.selectedId === row.id}
            />
          ))
        )}
      </Scroll>
      {props.pageCount > 1 ? (
        <div className="flex shrink-0 items-center justify-end border-t border-border px-3 py-2">
          <CompactPagination
            onPageChange={props.onPageChange}
            onPageSizeChange={props.onPageSizeChange}
            page={props.page}
            pageCount={props.pageCount}
            pageSize={props.pageSize}
          />
        </div>
      ) : null}
    </div>
  )
}

function CacheRow(props: {
  actions: ListAction<EnrichmentRow>[]
  onSelect: () => void
  row: EnrichmentRow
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
      <ProviderBadge provider={row.provider} />
      <div className="min-w-0 flex-1">
        <h3 className="truncate text-sm font-medium text-fg">
          {row.normalized.title || row.url}
        </h3>
        <p className="mt-1 truncate text-xs text-fg-subtle">
          {row.normalized.category}
          {row.normalized.subtype ? ` · ${row.normalized.subtype}` : ''}
        </p>
        <p className="mt-1 truncate text-xs text-fg-subtle">{row.url}</p>
      </div>
      <div className="flex shrink-0 flex-col items-end gap-1">
        <span className="text-xs tabular-nums text-fg-subtle">
          {row.failureCount > 0 ? (
            <span className="text-danger">
              {t('enrichment.cache.failureCount', { count: row.failureCount })}
            </span>
          ) : (
            relativeTimeFromNow(row.fetchedAt)
          )}
        </span>
        <RowActions actions={props.actions} target={row} />
      </div>
    </ListRow>
  )
}
