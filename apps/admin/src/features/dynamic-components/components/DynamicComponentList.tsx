import { Code2 } from 'lucide-react'

import { formatBytes } from '~/features/files/utils/format'
import { useI18n } from '~/i18n'
import type { ListAction } from '~/ui/list-actions'
import {
  buildMenuItemsFromActions,
  ListRow,
  RowActions,
} from '~/ui/list-actions'
import { cn } from '~/utils/cn'

import type { DynamicComponentItem } from '../types/dynamic-components'
import type { ComponentEntryReport } from '../utils/component-usage'
import { ComponentUsageBadge } from './ComponentUsageBadge'

export function DynamicComponentList(props: {
  actions: ReadonlyArray<ListAction<DynamicComponentItem>>
  cursorId: string | null
  items: DynamicComponentItem[]
  onSelect: (item: DynamicComponentItem) => void
  reports: Map<string, ComponentEntryReport>
  selectedId: string | null
}) {
  const { t } = useI18n()
  return (
    <>
      {props.items.map((item) => {
        const report = props.reports.get(item.id)
        const current = props.selectedId === item.id
        return (
          <ListRow
            ariaCurrent={current}
            className={cn(
              'group relative flex cursor-default items-center gap-3 border-b border-border py-2.5 pr-2 pl-4 last:border-b-0',
              'hover:bg-surface-inset data-popup-open:bg-surface-inset',
              current &&
                'bg-surface-inset before:absolute before:inset-y-0 before:left-0 before:w-0.5 before:bg-accent',
            )}
            cursor={props.cursorId === item.id}
            dataId={item.id}
            key={item.id}
            menuItems={() => buildMenuItemsFromActions(props.actions, item)}
            onSelect={() => props.onSelect(item)}
          >
            <span className="flex size-8 shrink-0 items-center justify-center rounded-sm bg-surface-inset text-fg-muted">
              <Code2 aria-hidden="true" className="size-4" />
            </span>
            <div className="min-w-0 flex-1">
              <div className="truncate text-sm font-medium text-fg">
                {item.name}
              </div>
              <div className="mt-1 flex min-w-0 items-center gap-2 text-xs text-fg-subtle">
                {report ? <ComponentUsageBadge report={report} /> : null}
                <span className="truncate">
                  {t('dynamicComponents.usage.versions', {
                    count: 1 + (item.previousUrls?.length ?? 0),
                  })}
                </span>
              </div>
            </div>
            <span className="shrink-0 text-xs tabular-nums text-fg-subtle">
              {report ? formatBytes(report.bytes) : null}
            </span>
            <RowActions actions={props.actions} target={item} />
          </ListRow>
        )
      })}
    </>
  )
}
