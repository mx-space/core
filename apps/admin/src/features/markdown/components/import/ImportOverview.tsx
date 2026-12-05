import { useI18n } from '~/i18n'
import { cn } from '~/utils/cn'

interface ImportOverviewProps {
  editedCount: number
  failedCount: number
  fileCount: number
  totalChars: number
}

export function ImportOverview(props: ImportOverviewProps) {
  const { t } = useI18n()
  const metrics = [
    { label: t('markdown.import.metric.files'), value: props.fileCount },
    {
      label: t('markdown.import.metric.ready'),
      tone: 'text-success',
      value: props.fileCount - props.failedCount,
    },
    {
      label: t('markdown.import.failPane.title'),
      tone: props.failedCount > 0 ? 'text-danger' : undefined,
      value: props.failedCount,
    },
    {
      label: t('markdown.import.editedBadge'),
      tone: props.editedCount > 0 ? 'text-info' : undefined,
      value: props.editedCount,
    },
    { label: t('markdown.import.metric.chars'), value: props.totalChars },
  ]

  return (
    <div className="flex h-full items-center justify-center p-6">
      <dl className="grid w-full max-w-md grid-cols-2 gap-px overflow-hidden rounded-sm border border-border bg-border">
        {metrics.map((metric) => (
          <div
            className="bg-surface-card p-4 last:col-span-2"
            key={metric.label}
          >
            <dt className="text-xs text-fg-subtle">{metric.label}</dt>
            <dd
              className={cn(
                'mt-1 text-base font-semibold tabular-nums',
                metric.tone ?? 'text-fg',
              )}
            >
              {metric.value.toLocaleString()}
            </dd>
          </div>
        ))}
      </dl>
    </div>
  )
}
