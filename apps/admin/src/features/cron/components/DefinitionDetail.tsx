import { ListTodo, Play } from 'lucide-react'
import type { ReactNode } from 'react'
import { Link } from 'react-router'

import type { CronTaskDefinition } from '~/api/cron-tasks'
import { useI18n } from '~/i18n'
import { DetailHeader } from '~/ui/layout/detail-header'
import { Button } from '~/ui/primitives/button'
import { Scroll } from '~/ui/primitives/scroll'

import { taskTypeLabelKeys } from '../constants'
import { formatDateTime, formatNullableDate } from '../utils/cron'

export function DefinitionDetail(props: {
  definition: CronTaskDefinition
  onBack: () => void
  onRun: () => void
  running: boolean
}) {
  const { t } = useI18n()
  const definition = props.definition
  const label = definition.description || t(taskTypeLabelKeys[definition.type])
  const runsHref = `/tasks?scope=cron&type=${encodeURIComponent(definition.type)}`

  return (
    <div className="flex h-full min-h-0 flex-col">
      <DetailHeader
        actions={
          <Button
            disabled={props.running}
            onClick={props.onRun}
            type="button"
            variant="secondary"
          >
            <Play aria-hidden="true" className="size-4" />
            {t('cron.definitions.run')}
          </Button>
        }
        onBack={props.onBack}
        subtitle={definition.type}
        title={label}
      />

      <Scroll className="flex-1" innerClassName="px-5 py-4 space-y-5">
        <section>
          <dl className="grid gap-2 text-xs">
            <Row label={t('cron.definitions.cronExpression')}>
              <code className="break-all rounded bg-surface-inset px-1.5 py-0.5 font-mono text-fg">
                {definition.cronExpression}
              </code>
            </Row>
            <Row label={t('cron.definitions.nextDate')}>
              {formatNullableDate(definition.nextDate, t)}
            </Row>
            {definition.lastDate ? (
              <Row label={t('cron.definitions.lastDate')}>
                {formatDateTime(definition.lastDate)}
              </Row>
            ) : null}
            <Row label={t('cron.detail.meta.type')}>
              <code className="break-all rounded bg-surface-inset px-1.5 py-0.5 font-mono text-fg">
                {definition.type}
              </code>
            </Row>
          </dl>
        </section>

        <section>
          <Link
            className="inline-flex h-8 items-center gap-2 rounded-sm border border-border bg-surface-card px-3 text-sm text-fg transition-colors hover:bg-surface-inset"
            to={runsHref}
          >
            <ListTodo aria-hidden="true" className="size-4" />
            {t('cron.definitions.viewRuns')}
          </Link>
        </section>
      </Scroll>
    </div>
  )
}

function Row(props: { children: ReactNode; label: string }) {
  return (
    <div className="grid grid-cols-[6rem_minmax(0,1fr)] gap-3">
      <dt className="text-fg-subtle">{props.label}</dt>
      <dd className="min-w-0 text-fg">{props.children}</dd>
    </div>
  )
}
