import { Search, Trash2 } from 'lucide-react'

import { useI18n } from '~/i18n'
import { PageTabRow } from '~/ui/layout/page-tab-row'
import { Button } from '~/ui/primitives/button'
import { Checkbox } from '~/ui/primitives/checkbox'

export function SubscribeTabRow(props: {
  canSelectAllMatching: boolean
  deletePending: boolean
  isAllSelected: boolean
  onClearSelection: () => void
  onDeleteSelected: () => void
  onSearchChange: (value: string) => void
  onSelectAllMatching: () => void
  onToggleSelectAll: () => void
  search: string
  appliedSearch: string
  selectedCount: number
  totalCount: number
}) {
  const { t } = useI18n()
  const hasSelection = props.selectedCount > 0

  return (
    <PageTabRow
      trailing={
        hasSelection ? (
          <>
            <span className="text-xs font-medium tabular-nums text-fg-muted">
              {t('subscribe.list.selected', { count: props.selectedCount })}
            </span>
            {props.canSelectAllMatching ? (
              <Button
                className="h-8 px-2"
                onClick={props.onSelectAllMatching}
                type="button"
                variant="subtle"
              >
                {props.appliedSearch
                  ? t('subscribe.list.selectAllMatching', {
                      count: props.totalCount,
                    })
                  : t('subscribe.list.selectEveryone', {
                      count: props.totalCount,
                    })}
              </Button>
            ) : null}
            <Button
              className="h-8 px-2"
              onClick={props.onClearSelection}
              type="button"
              variant="subtle"
            >
              {t('subscribe.list.deselectAll')}
            </Button>
            <Button
              className="h-8 px-2"
              disabled={props.deletePending}
              onClick={props.onDeleteSelected}
              type="button"
              variant="subtle"
            >
              <Trash2 aria-hidden="true" className="size-3.5" />
              {t('subscribe.list.batchDelete')}
            </Button>
          </>
        ) : null
      }
    >
      <Checkbox
        aria-label={t('subscribe.list.selectAllAria')}
        checked={props.isAllSelected}
        className="mr-2"
        indeterminate={hasSelection && !props.isAllSelected}
        onCheckedChange={props.onToggleSelectAll}
      />
      <label className="relative flex h-8 w-64 max-w-full items-center">
        <Search
          aria-hidden="true"
          className="pointer-events-none absolute left-2 size-3.5 text-fg-subtle"
        />
        <input
          aria-label={t('subscribe.list.searchPlaceholder')}
          className="shadow-xs outline-hidden h-8 w-full rounded-sm border border-border bg-surface-card pl-7 pr-2 text-sm text-fg placeholder:text-fg-subtle focus:border-accent focus-visible:ring-[3px] focus-visible:ring-accent/15"
          onChange={(event) => props.onSearchChange(event.target.value)}
          placeholder={t('subscribe.list.searchPlaceholder')}
          type="search"
          value={props.search}
        />
      </label>
    </PageTabRow>
  )
}
