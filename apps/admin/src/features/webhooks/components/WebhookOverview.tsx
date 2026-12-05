import type { WebhookModel } from '~/api/webhooks'
import { useI18n } from '~/i18n'
import { relativeTimeFromNow } from '~/utils/time'

import { scopeOptions } from '../constants'
import { StatusDot } from './WebhookPrimitives'

const RECENT_LIMIT = 5

export function WebhookOverview(props: {
  onSelect: (webhook: WebhookModel) => void
  webhooks: WebhookModel[]
}) {
  const { t } = useI18n()
  const enabled = props.webhooks.filter((webhook) => webhook.enabled).length
  const recent = [...props.webhooks]
    .sort((a, b) => (b.updated ?? '').localeCompare(a.updated ?? ''))
    .slice(0, RECENT_LIMIT)

  return (
    <div className="h-full overflow-y-auto">
      <div className="mx-auto max-w-2xl space-y-6 p-6">
        <dl className="grid grid-cols-3 gap-3">
          <OverviewStat
            label={t('webhooks.overview.total')}
            value={props.webhooks.length}
          />
          <OverviewStat label={t('webhooks.list.enabled')} value={enabled} />
          <OverviewStat
            label={t('webhooks.list.disabled')}
            value={props.webhooks.length - enabled}
          />
        </dl>

        <section className="space-y-2">
          <h3 className="text-xs font-medium text-fg-subtle">
            {t('webhooks.detail.scope')}
          </h3>
          <ul className="divide-y divide-border rounded border border-border">
            {scopeOptions.map((option) => (
              <li
                className="flex items-center justify-between px-3 py-2 text-sm"
                key={option.value}
              >
                <span className="text-fg-muted">{t(option.labelKey)}</span>
                <span className="tabular-nums text-fg">
                  {countScope(props.webhooks, option.value)}
                </span>
              </li>
            ))}
          </ul>
        </section>

        {recent.length > 0 ? (
          <section className="space-y-2">
            <h3 className="text-xs font-medium text-fg-subtle">
              {t('webhooks.overview.recent')}
            </h3>
            <ul className="divide-y divide-border rounded border border-border">
              {recent.map((webhook) => (
                <li key={webhook.id}>
                  <button
                    className="flex w-full items-center gap-3 px-3 py-2 text-left transition-colors hover:bg-surface-inset"
                    onClick={() => props.onSelect(webhook)}
                    type="button"
                  >
                    <StatusDot enabled={webhook.enabled} />
                    <span className="min-w-0 flex-1 truncate text-sm text-fg">
                      {webhook.payloadUrl || webhook.url}
                    </span>
                    {webhook.updated ? (
                      <span className="shrink-0 text-xs text-fg-subtle">
                        {relativeTimeFromNow(new Date(webhook.updated))}
                      </span>
                    ) : null}
                  </button>
                </li>
              ))}
            </ul>
          </section>
        ) : null}
      </div>
    </div>
  )
}

function countScope(webhooks: WebhookModel[], scope: number) {
  return webhooks.filter((webhook) => (webhook.scope & scope) === scope).length
}

function OverviewStat(props: { label: string; value: number }) {
  return (
    <div className="rounded border border-border bg-surface-inset px-4 py-3">
      <dt className="text-xs text-fg-subtle">{props.label}</dt>
      <dd className="mt-1 text-lg font-semibold tabular-nums text-fg">
        {props.value}
      </dd>
    </div>
  )
}
