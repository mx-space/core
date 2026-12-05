import {
  ArrowLeft,
  ExternalLink,
  Globe,
  Pencil,
  Shield,
  Trash2,
  Webhook,
} from 'lucide-react'

import type { WebhookModel } from '~/api/webhooks'
import { APP_SHELL_HEADER_HEIGHT_CLASS } from '~/constants/layout'
import { useI18n } from '~/i18n'
import { Badge } from '~/ui/primitives/badge'
import { Button } from '~/ui/primitives/button'
import { Scroll } from '~/ui/primitives/scroll'
import { cn } from '~/utils/cn'

import { getScopeText } from '../utils/webhooks'
import { EventBadge, InfoCard, StatusDot } from './WebhookPrimitives'
import { WebhookTestPanel } from './WebhookTestPanel'

export function WebhookDetail(props: {
  onBack: () => void
  onDelete: () => void
  onEdit: () => void
  showBack: boolean
  webhook: WebhookModel
}) {
  const { t } = useI18n()
  const targetUrl = props.webhook.payloadUrl || props.webhook.url

  return (
    <section className="flex min-h-0 flex-col border-b border-border">
      <div
        className={cn(
          'flex shrink-0 items-center justify-between border-b border-border px-4',
          APP_SHELL_HEADER_HEIGHT_CLASS,
        )}
      >
        <div className="flex min-w-0 items-center gap-2">
          {props.showBack ? (
            <Button
              aria-label={t('webhooks.detail.backAria')}
              className="h-8 px-2 lg:hidden"
              onClick={props.onBack}
              type="button"
              variant="subtle"
            >
              <ArrowLeft aria-hidden="true" className="size-4" />
            </Button>
          ) : null}
          <h2 className="truncate text-base font-semibold text-fg">
            {t('webhooks.detail.title')}
          </h2>
        </div>

        <div className="flex shrink-0 gap-2">
          <Button
            className="h-8 px-2"
            onClick={props.onEdit}
            type="button"
            variant="subtle"
          >
            <Pencil aria-hidden="true" className="size-3.5" />
            {t('webhooks.detail.edit')}
          </Button>
          <Button
            className="h-8 px-2 text-danger"
            onClick={props.onDelete}
            type="button"
            variant="subtle"
          >
            <Trash2 aria-hidden="true" className="size-3.5" />
            {t('webhooks.detail.delete')}
          </Button>
        </div>
      </div>

      <Scroll className="flex-1">
        <div className="mx-auto max-w-4xl space-y-6 p-6">
          <div className="flex items-start gap-4">
            <div className="relative shrink-0">
              <div className="flex size-14 items-center justify-center rounded-2xl bg-surface-inset">
                <Webhook aria-hidden="true" className="size-7 text-fg-subtle" />
              </div>
              <div className="absolute -bottom-1 -right-1 flex size-4 items-center justify-center rounded-full border-2 border-surface-card bg-surface-card">
                <StatusDot enabled={props.webhook.enabled} />
              </div>
            </div>

            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2">
                <h2 className="truncate text-lg font-semibold text-fg">
                  {targetUrl}
                </h2>
                {targetUrl ? (
                  <a
                    className="shrink-0 text-fg-subtle hover:text-fg-muted"
                    href={targetUrl}
                    rel="noreferrer"
                    target="_blank"
                  >
                    <ExternalLink aria-hidden="true" className="size-4" />
                  </a>
                ) : null}
              </div>
              <div className="mt-2 flex flex-wrap items-center gap-2 text-sm text-fg-subtle">
                <Badge pill size="sm" variant="soft">
                  {props.webhook.enabled
                    ? t('webhooks.detail.enabled')
                    : t('webhooks.detail.disabled')}
                </Badge>
                <span>{getScopeText(props.webhook.scope, t)}</span>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <InfoCard
              icon={Globe}
              label={t('webhooks.detail.scope')}
              value={getScopeText(props.webhook.scope, t)}
            />
            <InfoCard
              icon={Shield}
              label={t('webhooks.detail.secret')}
              value={
                props.webhook.secret
                  ? t('webhooks.detail.secretConfigured')
                  : t('webhooks.detail.secretNone')
              }
            />
          </div>

          <div className="space-y-3">
            <h3 className="text-sm font-medium text-fg-subtle">
              {t('webhooks.detail.eventsCount', {
                count: props.webhook.events.length,
              })}
            </h3>
            <div className="flex flex-wrap gap-2">
              {props.webhook.events.map((event) => (
                <EventBadge event={event} key={event} />
              ))}
            </div>
          </div>

          <WebhookTestPanel webhook={props.webhook} />
        </div>
      </Scroll>
    </section>
  )
}
