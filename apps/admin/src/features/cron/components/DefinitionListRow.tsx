import type { CronTaskDefinition } from '~/api/cron-tasks'
import { useI18n } from '~/i18n'
import type { ListAction } from '~/ui/list-actions'
import {
  buildMenuItemsFromActions,
  ListRow,
  RowActions,
} from '~/ui/list-actions'
import { cn } from '~/utils/cn'

import { taskTypeLabelKeys } from '../constants'
import { formatNullableDate } from '../utils/cron'

export function DefinitionListRow(props: {
  actions: ListAction<CronTaskDefinition>[]
  definition: CronTaskDefinition
  onSelect: () => void
  selected: boolean
}) {
  const { t } = useI18n()
  const label =
    props.definition.description || t(taskTypeLabelKeys[props.definition.type])

  return (
    <ListRow
      ariaCurrent={props.selected}
      className={cn(
        'group flex w-full cursor-pointer items-center gap-3 border-b border-border px-4 py-2.5 text-left transition-colors',
        props.selected
          ? 'bg-surface-inset shadow-[inset_2px_0_0_var(--color-accent)]'
          : 'hover:bg-surface-inset data-popup-open:bg-surface-inset',
      )}
      dataId={props.definition.type}
      menuItems={() =>
        buildMenuItemsFromActions(props.actions, props.definition)
      }
      onSelect={props.onSelect}
      role="option"
      selected={props.selected}
    >
      <div className="min-w-0 flex-1">
        <div className="truncate text-sm font-medium text-fg">{label}</div>
        <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-fg-muted">
          <code className="rounded bg-surface-inset px-1.5 py-0.5 font-mono">
            {props.definition.cronExpression}
          </code>
          <span className="truncate">
            {formatNullableDate(props.definition.nextDate, t)}
          </span>
        </div>
      </div>
      <RowActions actions={props.actions} target={props.definition} />
    </ListRow>
  )
}
