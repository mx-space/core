import { Trash2 } from 'lucide-react'

import { ContentListSelectionControls } from '~/features/_shared/components/content-list-toolbar'
import { useI18n } from '~/i18n'
import type { ListSelectionAPI } from '~/ui/list-actions'
import { cn } from '~/utils/cn'

export function ListSelectionRow<T>(props: {
  className?: string
  deleting: boolean
  getId: (item: T) => string
  items: T[]
  onDelete: (ids: string[]) => void
  selection: ListSelectionAPI<T>
}) {
  const { t } = useI18n()
  const { selection } = props
  const allSelected =
    props.items.length > 0 &&
    props.items.every((item) => selection.isSelected(props.getId(item)))

  return (
    <div
      className={cn(
        'sticky top-0 z-10 flex h-10 shrink-0 items-center gap-2 border-b border-border bg-background px-4',
        props.className,
      )}
    >
      <ContentListSelectionControls
        selection={{
          allVisibleSelected: allSelected,
          bulkActionDisabled: props.deleting,
          bulkActionIcon: <Trash2 aria-hidden="true" className="size-3.5" />,
          bulkActionLabel: t('common.selection.bulkDelete'),
          hasVisibleItems: props.items.length > 0,
          indeterminate: selection.size > 0 && !allSelected,
          onBulkAction: () =>
            props.onDelete(selection.getSelectedTargets().map(props.getId)),
          onToggleAllVisible: (checked) =>
            checked ? selection.selectAll() : selection.clear(),
          selectAllLabel: t('common.selection.selectPage'),
          selectedCount: selection.size,
          selectedLabel: t('common.selection.selectedCount', {
            count: selection.size,
          }),
        }}
      />
      {selection.size === 0 ? (
        <span className="text-xs text-fg-subtle">
          {t('common.selection.selectPage')}
        </span>
      ) : null}
    </div>
  )
}
