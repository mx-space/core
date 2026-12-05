import type { WebhookTestResult } from '~/api/webhooks'
import { useI18n } from '~/i18n'
import { cn } from '~/utils/cn'

export function WebhookTestOutcome(props: { result: WebhookTestResult }) {
  const { t } = useI18n()
  const { result } = props

  return (
    <div className="space-y-2">
      <p
        className={cn(
          'text-sm tabular-nums',
          result.success ? 'text-success' : 'text-danger',
        )}
      >
        {result.status === 0
          ? t('webhooks.detail.testUnreachable', { ms: result.durationMs })
          : t(
              result.success
                ? 'webhooks.detail.testDelivered'
                : 'webhooks.detail.testRejected',
              { ms: result.durationMs, status: result.status },
            )}
      </p>
      {result.responseExcerpt ? (
        <div className="space-y-1">
          <p className="text-xs text-fg-subtle">
            {t('webhooks.detail.testResponseExcerpt')}
          </p>
          <pre className="max-h-40 overflow-auto rounded-md bg-surface-inset p-3 font-mono text-xs break-all whitespace-pre-wrap text-fg-muted">
            {result.responseExcerpt}
          </pre>
        </div>
      ) : null}
    </div>
  )
}
