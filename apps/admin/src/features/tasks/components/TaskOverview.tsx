import { ListTodo } from 'lucide-react'

import type { AITask } from '~/api/tasks'
import { AITaskStatus } from '~/api/tasks'
import { useI18n } from '~/i18n'
import type { TranslationKey } from '~/i18n/types'
import { EmptyState } from '~/ui/patterns/EmptyState'
import { Button } from '~/ui/primitives/button'
import { Scroll } from '~/ui/primitives/scroll'
import { cn } from '~/utils/cn'

import type { TaskStatusCategory } from '../constants'
import { statusCategoryStatuses, statusIcon } from '../constants'
import {
  formatRelativeTimestamp,
  getEffectiveStatus,
  getTaskTypeLabel,
  statusIconClassName,
} from '../utils/tasks'

const categories: Array<{
  className: string
  key: TaskStatusCategory
  labelKey: TranslationKey
}> = [
  {
    className: 'text-info',
    key: 'active',
    labelKey: 'tasks.statusCategory.active',
  },
  {
    className: 'text-danger',
    key: 'failed',
    labelKey: 'tasks.statusCategory.failed',
  },
  {
    className: 'text-success',
    key: 'completed',
    labelKey: 'tasks.statusCategory.completed',
  },
  {
    className: 'text-fg-subtle',
    key: 'cancelled',
    labelKey: 'tasks.statusCategory.cancelled',
  },
]

function countByCategory(tasks: AITask[], category: TaskStatusCategory) {
  const statuses = statusCategoryStatuses[category]
  return tasks.filter((task) => statuses.includes(getEffectiveStatus(task)))
    .length
}

export function TaskOverview(props: {
  onOpen: (id: string) => void
  tasks: AITask[]
  total: number
}) {
  const { t } = useI18n()
  const recent = props.tasks.slice(0, 5)

  return (
    <Scroll className="h-full" innerClassName="mx-auto max-w-lg px-6 py-10">
      <div className="flex items-center gap-3">
        <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-surface-inset">
          <ListTodo aria-hidden="true" className="size-4 text-fg-muted" />
        </span>
        <p className="text-sm font-medium text-fg">
          {t('tasks.overview.sentence', { count: props.total })}
        </p>
      </div>

      {props.tasks.length > 0 ? (
        <section className="mt-8">
          <h3 className="mb-2 text-xs font-medium text-fg-subtle">
            {t('tasks.overview.distribution', { count: props.tasks.length })}
          </h3>
          <dl className="grid grid-cols-4 divide-x divide-border rounded-sm border border-border">
            {categories.map((category) => (
              <div className="px-3 py-2" key={category.key}>
                <dt className="truncate text-xs text-fg-subtle">
                  {t(category.labelKey)}
                </dt>
                <dd
                  className={cn(
                    'mt-0.5 text-base font-semibold tabular-nums',
                    category.className,
                  )}
                >
                  {countByCategory(props.tasks, category.key)}
                </dd>
              </div>
            ))}
          </dl>
        </section>
      ) : null}

      {recent.length > 0 ? (
        <section className="mt-8">
          <h3 className="mb-2 text-xs font-medium text-fg-subtle">
            {t('tasks.overview.recent')}
          </h3>
          <ul className="divide-y divide-border rounded-sm border border-border">
            {recent.map((task) => {
              const status = getEffectiveStatus(task)
              const Icon = statusIcon[status]
              return (
                <li key={task.id}>
                  <button
                    className="flex w-full items-center gap-2 px-3 py-2 text-left transition-colors hover:bg-surface-inset focus-visible:outline-hidden focus-visible:ring-[3px] focus-visible:ring-accent/15"
                    onClick={() => props.onOpen(task.id)}
                    type="button"
                  >
                    <Icon
                      aria-hidden="true"
                      className={cn(
                        'size-3.5 shrink-0',
                        status === AITaskStatus.Running && 'animate-spin',
                        statusIconClassName(status),
                      )}
                    />
                    <span className="min-w-0 flex-1 truncate text-sm text-fg">
                      {getTaskTypeLabel(task.type, t)}
                    </span>
                    <span className="shrink-0 text-xs tabular-nums text-fg-subtle">
                      {formatRelativeTimestamp(task.createdAt)}
                    </span>
                  </button>
                </li>
              )
            })}
          </ul>
        </section>
      ) : null}
    </Scroll>
  )
}

export function TasksCenteredEmpty(props: { onAction: () => void }) {
  const { t } = useI18n()
  return (
    <div className="flex h-full min-h-72 items-center justify-center px-6">
      <EmptyState
        action={
          <Button onClick={props.onAction} type="button" variant="secondary">
            {t('tasks.empty.openAiOverview')}
          </Button>
        }
        icon={ListTodo}
        title={t('tasks.empty.tasksDescription')}
      />
    </div>
  )
}
