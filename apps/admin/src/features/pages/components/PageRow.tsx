import { FileText, GripVertical } from 'lucide-react'
import type { DragEvent } from 'react'
import { Link } from 'react-router'

import { useI18n } from '~/i18n'
import type { PageModel } from '~/models/page'
import type { ListAction } from '~/ui/list-actions'
import { buildMenuItemsFromActions, RowActions } from '~/ui/list-actions'
import { ContextMenuTrigger } from '~/ui/overlay/context-menu'
import { cn } from '~/utils/cn'
import { relativeTimeFromNow } from '~/utils/time'

export function PageRow(props: {
  actions: ReadonlyArray<ListAction<PageModel>>
  dragging: boolean
  index: number
  onDragEnd: () => void
  onDragOver: (event: DragEvent<HTMLElement>) => void
  onDragStart: (event: DragEvent<HTMLElement>) => void
  onDrop: (event: DragEvent<HTMLElement>) => void
  page: PageModel
  reordering: boolean
}) {
  const { t } = useI18n()
  const page = props.page
  const title = page.title || t('pages.row.untitled')

  return (
    <ContextMenuTrigger
      items={() => buildMenuItemsFromActions(props.actions, page)}
    >
      <article
        className={cn(
          'group flex items-center gap-3 px-4 py-3 transition-colors hover:bg-surface-inset data-popup-open:bg-surface-inset',
          props.dragging && 'bg-surface-inset opacity-60',
        )}
        onDragOver={props.onDragOver}
        onDrop={props.onDrop}
      >
        <button
          aria-label={t('pages.list.dragLabel', { title })}
          className="inline-flex size-5 shrink-0 cursor-grab items-center justify-center self-start rounded-sm text-fg-subtle transition-colors hover:bg-surface-inset hover:text-fg-muted active:cursor-grabbing disabled:cursor-not-allowed disabled:opacity-40"
          disabled={props.reordering}
          draggable={!props.reordering}
          onDragEnd={props.onDragEnd}
          onDragStart={props.onDragStart}
          type="button"
        >
          <GripVertical aria-hidden="true" className="size-4" />
        </button>
        <div className="min-w-0 flex-1">
          <div className="flex min-w-0 items-center gap-2">
            <FileText aria-hidden="true" className="size-4 text-fg-subtle" />
            <Link
              className="outline-hidden truncate text-sm font-medium text-fg transition-colors hover:text-fg-muted focus-visible:underline"
              to={`/pages/edit?id=${encodeURIComponent(page.id)}`}
            >
              {title}
            </Link>
            {typeof page.order === 'number' ? (
              <span className="rounded-sm bg-surface-inset px-1.5 py-0.5 text-xs text-fg-muted">
                #{page.order}
              </span>
            ) : null}
          </div>
          <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-fg-muted">
            <span>{t('pages.row.orderIndex', { index: props.index + 1 })}</span>
            <span>/{page.slug}</span>
            {page.subtitle ? <span>{page.subtitle}</span> : null}
            <time dateTime={page.createdAt}>
              {relativeTimeFromNow(page.createdAt)}
            </time>
          </div>
        </div>
        <RowActions actions={props.actions} target={page} />
      </article>
    </ContextMenuTrigger>
  )
}
