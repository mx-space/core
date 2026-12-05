import { ChevronLeft, ChevronRight } from 'lucide-react'

import { useI18n } from '~/i18n'
import { Button } from '~/ui/primitives/button'
import { SelectField } from '~/ui/primitives/select'

import { searchIndexPageSizeOptions } from '../constants'

export function SearchIndexPagination(props: {
  onPage: (page: number) => void
  onPageSize: (size: number) => void
  page: number
  pageCount: number
  pageSize: number
}) {
  const { t } = useI18n()
  return (
    <div className="flex shrink-0 items-center justify-between gap-3 border-t border-border px-4 py-2">
      <SelectField
        aria-label={t('searchIndex.pagination.pageSizeAria')}
        onValueChange={(value) => props.onPageSize(value)}
        options={searchIndexPageSizeOptions.map((size) => ({
          label: t('searchIndex.pagination.pageSize', { size }),
          value: size,
        }))}
        triggerClassName="h-8 text-xs"
        value={props.pageSize}
      />
      <div className="flex items-center gap-1">
        <Button
          aria-label={t('common.pagination.previousPage')}
          disabled={props.page <= 1}
          iconOnly
          onClick={() => props.onPage(Math.max(1, props.page - 1))}
          type="button"
          variant="ghost"
        >
          <ChevronLeft aria-hidden="true" className="size-4" />
        </Button>
        <span className="px-1 text-xs tabular-nums text-fg-subtle">
          {props.page} / {props.pageCount}
        </span>
        <Button
          aria-label={t('common.pagination.nextPage')}
          disabled={props.page >= props.pageCount}
          iconOnly
          onClick={() =>
            props.onPage(Math.min(props.pageCount, props.page + 1))
          }
          type="button"
          variant="ghost"
        >
          <ChevronRight aria-hidden="true" className="size-4" />
        </Button>
      </div>
    </div>
  )
}
