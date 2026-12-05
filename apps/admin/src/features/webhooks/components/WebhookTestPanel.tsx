import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Play } from 'lucide-react'
import { useEffect, useState } from 'react'

import type { WebhookModel, WebhookTestResult } from '~/api/webhooks'
import { getWebhookEvents, testWebhook } from '~/api/webhooks'
import { useI18n } from '~/i18n'
import { adminQueryKeys } from '~/query/keys'
import { Button } from '~/ui/primitives/button'
import { SelectField } from '~/ui/primitives/select'
import { cn } from '~/utils/cn'

export function WebhookTestPanel(props: { webhook: WebhookModel }) {
  const { t } = useI18n()
  const queryClient = useQueryClient()
  const subscribesAll = props.webhook.events.includes('all')

  const eventsQuery = useQuery({
    enabled: subscribesAll,
    queryFn: getWebhookEvents,
    queryKey: adminQueryKeys.webhooks.events(),
  })
  const events = subscribesAll ? (eventsQuery.data ?? []) : props.webhook.events
  const [event, setEvent] = useState('')
  const [result, setResult] = useState<WebhookTestResult | null>(null)

  useEffect(() => {
    setResult(null)
    setEvent('')
  }, [props.webhook.id])

  const selected = events.includes(event) ? event : (events[0] ?? '')

  const mutation = useMutation({
    mutationFn: () => testWebhook(props.webhook.id, selected),
    onSuccess: async (next) => {
      setResult(next)
      await queryClient.invalidateQueries({
        queryKey: adminQueryKeys.webhooks.dispatchesRoot(props.webhook.id),
      })
    },
    onError: () => setResult(null),
  })

  return (
    <div className="space-y-3">
      <h3 className="text-sm font-medium text-fg-muted">
        {t('webhooks.detail.testTitle')}
      </h3>
      <div className="flex flex-wrap items-center gap-2">
        <SelectField
          aria-label={t('webhooks.detail.testEventAria')}
          onValueChange={setEvent}
          options={events.map((value) => ({ label: value, value }))}
          triggerClassName="h-8 min-w-48 font-mono text-xs"
          value={selected}
        />
        <Button
          className="h-8 px-3"
          disabled={!selected || mutation.isPending}
          onClick={() => mutation.mutate()}
          type="button"
          variant="secondary"
        >
          <Play aria-hidden="true" className="size-3.5" />
          {mutation.isPending
            ? t('webhooks.detail.testSending')
            : t('webhooks.detail.testSend')}
        </Button>
      </div>
      {mutation.isError ? (
        <p className="text-sm text-danger">{t('webhooks.toast.testFailed')}</p>
      ) : result ? (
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
      ) : null}
    </div>
  )
}
