import { ChevronLeft, ChevronRight } from 'lucide-react'

import { useI18n } from '~/i18n'
import type { Pager } from '~/models/base'
import { cn } from '~/utils/cn'

interface ReadersPaginationFooterProps {
  pagination: Pager
  page: number
  onPageChange: (page: number) => void
}

const navButtonClass =
  'inline-flex size-7 items-center justify-center rounded text-fg-muted transition-colors hover:bg-surface-inset disabled:pointer-events-none disabled:opacity-40'

export function ReadersPaginationFooter(props: ReadersPaginationFooterProps) {
  const { t } = useI18n()
  const { page, pagination } = props
  const totalPages = Math.max(1, pagination.totalPages)
  if (totalPages <= 1) return null

  return (
    <div className="flex shrink-0 items-center justify-between border-t border-border px-4 py-2.5">
      <button
        aria-label={t('common.pagination.previousPage')}
        className={navButtonClass}
        disabled={page <= 1}
        onClick={() => props.onPageChange(page - 1)}
        type="button"
      >
        <ChevronLeft aria-hidden="true" className="size-4" />
      </button>
      <span className={cn('text-xs tabular-nums text-fg-subtle')}>
        {page} / {totalPages}
      </span>
      <button
        aria-label={t('common.pagination.nextPage')}
        className={navButtonClass}
        disabled={page >= totalPages}
        onClick={() => props.onPageChange(page + 1)}
        type="button"
      >
        <ChevronRight aria-hidden="true" className="size-4" />
      </button>
    </div>
  )
}
