import { useI18n } from '~/i18n'
import type { EnrichmentCaptureJoinedRow } from '~/models/enrichment'
import { CompactPagination } from '~/ui/data/compact-pagination'
import type { ListAction } from '~/ui/list-actions'
import {
  buildMenuItemsFromActions,
  ListRow,
  RowActions,
} from '~/ui/list-actions'
import { Scroll } from '~/ui/primitives/scroll'
import { cn } from '~/utils/cn'

import { formatBytes } from '../utils/enrichment'
import { ListEmpty, ListLoading } from './EnrichmentPrimitives'

export function CaptureListPanel(props: {
  actions: ListAction<EnrichmentCaptureJoinedRow>[]
  loading: boolean
  onPageChange: (page: number) => void
  onPageSizeChange: (size: number) => void
  onSelect: (row: EnrichmentCaptureJoinedRow) => void
  page: number
  pageCount: number
  pageSize: number
  quota: null | string
  rows: EnrichmentCaptureJoinedRow[]
  selectedId: null | string
}) {
  const { t } = useI18n()
  return (
    <div className="flex h-full min-h-0 flex-col">
      <Scroll className="flex-1">
        {props.loading && props.rows.length === 0 ? (
          <ListLoading />
        ) : props.rows.length === 0 ? (
          <ListEmpty label={t('enrichment.capture.empty')} />
        ) : (
          props.rows.map((row) => (
            <CaptureRow
              actions={props.actions}
              key={row.enrichmentId}
              onSelect={() => props.onSelect(row)}
              row={row}
              selected={props.selectedId === row.enrichmentId}
            />
          ))
        )}
      </Scroll>
      {props.quota || props.pageCount > 1 ? (
        <div className="flex shrink-0 items-center justify-between gap-2 border-t border-border px-3 py-2 text-xs text-fg-muted">
          <span className="truncate tabular-nums">{props.quota}</span>
          {props.pageCount > 1 ? (
            <CompactPagination
              onPageChange={props.onPageChange}
              onPageSizeChange={props.onPageSizeChange}
              page={props.page}
              pageCount={props.pageCount}
              pageSize={props.pageSize}
              pageSizes={[10, 20, 50]}
            />
          ) : null}
        </div>
      ) : null}
    </div>
  )
}

function CaptureRow(props: {
  actions: ListAction<EnrichmentCaptureJoinedRow>[]
  onSelect: () => void
  row: EnrichmentCaptureJoinedRow
  selected: boolean
}) {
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
      dataId={row.enrichmentId}
      menuItems={() => buildMenuItemsFromActions(props.actions, row)}
      onSelect={props.onSelect}
      role="option"
      selected={props.selected}
    >
      <div className="flex size-14 shrink-0 items-center justify-center overflow-hidden rounded bg-surface-inset">
        <img
          alt=""
          className="h-full w-full object-cover"
          src={row.publicUrl}
        />
      </div>
      <div className="min-w-0 flex-1">
        <h3 className="truncate text-sm font-medium text-fg">
          {row.title || row.url}
        </h3>
        <p className="mt-1 truncate text-xs text-fg-subtle">
          {row.provider} · {formatBytes(row.bytes)} · {row.width} x {row.height}
        </p>
        <p className="mt-1 truncate text-xs text-fg-subtle">{row.url}</p>
      </div>
      <RowActions actions={props.actions} target={row} />
    </ListRow>
  )
}
