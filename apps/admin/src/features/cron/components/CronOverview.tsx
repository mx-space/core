import type { CronTaskDefinition } from '~/api/cron-tasks'
import { useI18n } from '~/i18n'
import { Scroll } from '~/ui/primitives/scroll'

import { taskTypeLabelKeys } from '../constants'
import { formatDateTime } from '../utils/cron'

const LIMIT = 5

export function CronOverview(props: {
  definitions: CronTaskDefinition[]
  onOpen: (definition: CronTaskDefinition) => void
}) {
  const { t } = useI18n()
  const upcoming = props.definitions
    .filter((definition) => definition.nextDate)
    .sort((a, b) => Date.parse(a.nextDate ?? '') - Date.parse(b.nextDate ?? ''))
    .slice(0, LIMIT)
  const recent = props.definitions
    .filter((definition) => definition.lastDate)
    .sort((a, b) => Date.parse(b.lastDate ?? '') - Date.parse(a.lastDate ?? ''))
    .slice(0, LIMIT)

  const renderList = (
    items: CronTaskDefinition[],
    pickDate: (definition: CronTaskDefinition) => string | null | undefined,
  ) => (
    <ul className="divide-y divide-border rounded border border-border">
      {items.map((definition) => {
        const date = pickDate(definition)
        return (
          <li key={definition.type}>
            <button
              className="flex w-full items-center justify-between gap-3 px-4 py-2.5 text-left text-sm transition-colors hover:bg-surface-inset"
              onClick={() => props.onOpen(definition)}
              type="button"
            >
              <span className="truncate text-fg">
                {definition.description ||
                  t(taskTypeLabelKeys[definition.type])}
              </span>
              <span className="shrink-0 text-xs tabular-nums text-fg-subtle">
                {date ? formatDateTime(date) : '-'}
              </span>
            </button>
          </li>
        )
      })}
    </ul>
  )

  return (
    <Scroll className="h-full" innerClassName="p-6">
      <div className="mx-auto max-w-3xl space-y-6">
        <div className="rounded border border-border p-4">
          <div className="text-xs text-fg-subtle">
            {t('cron.overview.total')}
          </div>
          <div className="mt-1 text-lg font-semibold tabular-nums text-fg">
            {props.definitions.length}
          </div>
        </div>
        {upcoming.length > 0 ? (
          <section>
            <h3 className="mb-2 text-sm font-medium text-fg-muted">
              {t('cron.overview.upcoming')}
            </h3>
            {renderList(upcoming, (definition) => definition.nextDate)}
          </section>
        ) : null}
        {recent.length > 0 ? (
          <section>
            <h3 className="mb-2 text-sm font-medium text-fg-muted">
              {t('cron.overview.recent')}
            </h3>
            {renderList(recent, (definition) => definition.lastDate)}
          </section>
        ) : null}
      </div>
    </Scroll>
  )
}
