import { ChevronRight, RefreshCw } from 'lucide-react'

import type { WebhookEventRecord } from '~/api/webhooks'
import { useI18n } from '~/i18n'
import { Badge } from '~/ui/primitives/badge'
import { Button } from '~/ui/primitives/button'

import { formatDateTime } from '../utils/webhooks'
import { EventBadge, JsonBlock, StatusDot } from './WebhookPrimitives'

export function DispatchRow(props: {
  dispatch: WebhookEventRecord
  expanded: boolean
  onRedispatch: () => void
  onToggle: () => void
}) {
  const { t } = useI18n()
  return (
    <div>
      <button
        className="flex w-full items-center gap-3 border-b border-border px-4 py-3 text-left transition-colors hover:bg-surface-inset"
        onClick={props.onToggle}
        type="button"
      >
        <ChevronRight
          aria-hidden="true"
          className={[
            'size-3.5 shrink-0 text-fg-subtle transition-transform',
            props.expanded ? 'rotate-90' : '',
          ].join(' ')}
        />
        <StatusDot enabled={props.dispatch.success} />
        <div className="min-w-0 flex-1">
          <EventBadge event={props.dispatch.event} />
        </div>
        <Badge
          size="sm"
          tone={props.dispatch.success ? 'success' : 'danger'}
          variant="soft"
        >
          {props.dispatch.status}
        </Badge>
        <time
          className="shrink-0 text-xs text-fg-subtle"
          dateTime={props.dispatch.timestamp}
        >
          {formatDateTime(props.dispatch.timestamp)}
        </time>
      </button>
      {props.expanded ? (
        <div className="border-b border-border bg-surface-inset px-4 py-3">
          <div className="mb-3 flex justify-end">
            <Button
              className="h-8 px-2"
              onClick={props.onRedispatch}
              type="button"
              variant="subtle"
            >
              <RefreshCw aria-hidden="true" className="size-3.5" />
              {t('webhooks.dispatch.redispatch')}
            </Button>
          </div>
          <div className="grid gap-3 lg:grid-cols-2">
            <JsonBlock content={props.dispatch.payload} label="Payload" />
            <JsonBlock content={props.dispatch.response} label="Response" />
          </div>
        </div>
      ) : null}
    </div>
  )
}
