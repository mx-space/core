import { Trash2 } from 'lucide-react'

import { useI18n } from '~/i18n'
import { Checkbox } from '~/ui/primitives/checkbox'
import { cn } from '~/utils/cn'

export function OrphanSelectionBar(props: {
  allVisibleSelected: boolean
  deletePending: boolean
  indeterminate: boolean
  onClearAll: () => void
  onDelete: () => void
  onSelectAcross: () => void
  onTogglePage: (checked: boolean) => void
  pageCount: number
  selectAllAcross: boolean
  selectedCount: number
  total: number
}) {
  const { t } = useI18n()
  const hasSelection = props.selectedCount > 0 || props.selectAllAcross

  return (
    <div
      className="grid min-h-12 shrink-0 grid-cols-[2.5rem_minmax(0,1fr)_auto] items-center gap-x-1 border-b border-border bg-surface-inset px-2 py-1 text-xs"
      data-testid="orphan-files-selection-bar"
    >
      <label
        aria-label={t('files.orphans.selectCurrentPage')}
        className="inline-flex size-10 cursor-pointer items-center justify-center"
        title={t('files.orphans.selectCurrentPage')}
      >
        <Checkbox
          aria-label={t('files.orphans.selectCurrentPage')}
          checked={props.allVisibleSelected || props.selectAllAcross}
          indeterminate={props.indeterminate}
          onCheckedChange={props.onTogglePage}
        />
      </label>
      <span className="min-w-0 truncate whitespace-nowrap tabular-nums text-fg-muted">
        {props.selectAllAcross
          ? t('files.orphans.allSelected', { count: props.total })
          : props.selectedCount > 0
            ? t('files.orphans.selectedCount', { count: props.selectedCount })
            : t('files.orphans.selectCurrentPage')}
      </span>
      <button
        aria-hidden={!hasSelection}
        className={cn(
          'inline-flex h-8 shrink-0 items-center gap-1 rounded px-2 text-xs text-danger transition-colors hover:bg-danger-soft disabled:pointer-events-none disabled:opacity-50',
          !hasSelection && 'pointer-events-none invisible',
        )}
        disabled={!hasSelection || props.deletePending}
        onClick={props.onDelete}
        tabIndex={hasSelection ? undefined : -1}
        type="button"
      >
        <Trash2 aria-hidden="true" className="size-3.5" />
        <span className="whitespace-nowrap tabular-nums">
          {props.selectAllAcross
            ? t('files.orphans.deleteAll', { count: props.total })
            : t('files.orphans.deleteSelected', { count: props.selectedCount })}
        </span>
      </button>
      {props.allVisibleSelected &&
      props.pageCount > 1 &&
      !props.selectAllAcross ? (
        <button
          className="col-start-2 col-end-4 inline-flex min-h-10 min-w-0 items-center self-stretch text-left leading-tight text-fg underline-offset-2 hover:underline"
          onClick={props.onSelectAcross}
          type="button"
        >
          {t('files.orphans.selectEvery', { count: props.total })}
        </button>
      ) : null}
      {props.selectAllAcross ? (
        <button
          className="col-start-2 col-end-4 inline-flex min-h-10 min-w-0 items-center self-stretch text-left leading-tight text-fg underline-offset-2 hover:underline"
          onClick={props.onClearAll}
          type="button"
        >
          {t('files.orphans.deselectAll')}
        </button>
      ) : null}
    </div>
  )
}
