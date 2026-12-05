import { AlertTriangle } from 'lucide-react'

import { useI18n } from '~/i18n'
import type { ListAction } from '~/ui/list-actions'
import { buildMenuItemsFromActions, RowActions } from '~/ui/list-actions'
import { ContextMenuTrigger } from '~/ui/overlay/context-menu'
import { Badge } from '~/ui/primitives/badge'
import { cn } from '~/utils/cn'

interface FileQueueItemProps {
  actions: ListAction<string>[]
  edited: boolean
  failed: boolean
  filename: string
  onSelect: (filename: string) => void
  selected: boolean
}

export function FileQueueItem(props: FileQueueItemProps) {
  const { t } = useI18n()
  const dotClass = props.failed
    ? 'bg-danger'
    : props.edited
      ? 'bg-info'
      : 'bg-success'

  return (
    <ContextMenuTrigger
      items={() => buildMenuItemsFromActions(props.actions, props.filename)}
    >
      <div
        aria-selected={props.selected}
        className={cn(
          'group flex h-12 cursor-pointer items-center gap-3 border-b border-border pl-3 pr-1.5 transition-colors last:border-b-0',
          props.selected
            ? 'bg-surface-inset shadow-[inset_2px_0_0_var(--color-accent)]'
            : 'hover:bg-surface-inset/60',
        )}
        onClick={() => props.onSelect(props.filename)}
        role="option"
        tabIndex={0}
        onKeyDown={(event) => {
          if (event.target !== event.currentTarget) return
          if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault()
            props.onSelect(props.filename)
          }
        }}
      >
        <span
          aria-hidden="true"
          className={cn('size-2 shrink-0 rounded-full', dotClass)}
        />
        <span className="min-w-0 flex-1 truncate text-sm text-fg">
          {props.filename}
        </span>
        {props.failed ? (
          <Badge size="sm" tone="danger">
            <AlertTriangle aria-hidden="true" className="size-3" />
            {t('markdown.import.failPane.title')}
          </Badge>
        ) : props.edited ? (
          <Badge size="sm" tone="info">
            {t('markdown.import.editedBadge')}
          </Badge>
        ) : null}
        <RowActions actions={props.actions} target={props.filename} />
      </div>
    </ContextMenuTrigger>
  )
}
