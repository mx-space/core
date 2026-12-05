import { AlertCircle, Loader2, X } from 'lucide-react'
import { Link } from 'react-router'

import { useI18n } from '~/i18n'
import { Button } from '~/ui/primitives/button'

import type { PendingAiTask } from '../../hooks/use-pending-ai-tasks'

export function PendingTaskCards(props: {
  onDismiss: (taskId: string) => void
  tasks: PendingAiTask[]
}) {
  const { t } = useI18n()
  if (props.tasks.length === 0) return null

  return (
    <ul className="mt-3 space-y-2">
      {props.tasks.map((task) => (
        <li
          className="flex items-start gap-3 rounded border border-border bg-surface-card px-3 py-2.5 text-sm"
          data-pending-task={task.status}
          key={task.taskId}
        >
          {task.status === 'running' ? (
            <Loader2
              aria-hidden="true"
              className="mt-0.5 size-4 shrink-0 animate-spin text-info"
            />
          ) : (
            <AlertCircle
              aria-hidden="true"
              className="mt-0.5 size-4 shrink-0 text-danger"
            />
          )}
          <div className="min-w-0 flex-1">
            <p className="text-fg">
              {task.status === 'running'
                ? t('ai.pending.running')
                : t('ai.pending.failed')}
            </p>
            {task.error ? (
              <p className="mt-0.5 break-words text-xs text-fg-muted">
                {task.error}
              </p>
            ) : null}
            <Link
              className="mt-1 inline-block text-xs text-fg-muted underline-offset-2 hover:underline"
              to={`/tasks/${encodeURIComponent(task.taskId)}`}
            >
              {t('ai.pending.viewTask')}
            </Link>
          </div>
          {task.status === 'failed' ? (
            <Button
              aria-label={t('common.close')}
              iconOnly
              onClick={() => props.onDismiss(task.taskId)}
              type="button"
              variant="subtle"
            >
              <X aria-hidden="true" className="size-4" />
            </Button>
          ) : null}
        </li>
      ))}
    </ul>
  )
}
