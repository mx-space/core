import type { Globe } from 'lucide-react'

import { Badge } from '~/ui/primitives/badge'
import { Scroll } from '~/ui/primitives/scroll'

import { formatJson, getEventTone } from '../utils/webhooks'

export function StatusDot(props: { enabled: boolean }) {
  return (
    <span
      className={[
        'inline-flex size-2 shrink-0 rounded-full',
        props.enabled ? 'bg-success' : 'bg-fg-subtle',
      ].join(' ')}
    />
  )
}

export function EventBadge(props: { event: string }) {
  return (
    <Badge size="sm" tone={getEventTone(props.event)} variant="soft">
      {props.event}
    </Badge>
  )
}

export function InfoCard(props: {
  icon: typeof Globe
  label: string
  value: string
}) {
  const Icon = props.icon

  return (
    <div className="rounded border border-border p-4">
      <div className="mb-2 flex items-center gap-2 text-fg-subtle">
        <Icon aria-hidden="true" className="size-4" />
        <span className="text-xs">{props.label}</span>
      </div>
      <div className="text-sm font-medium text-fg">{props.value}</div>
    </div>
  )
}

export function JsonBlock(props: { content: unknown; label: string }) {
  return (
    <div>
      <div className="mb-1 text-xs font-medium text-fg-subtle">
        {props.label}
      </div>
      <Scroll
        className="rounded bg-surface-inset"
        orientation="both"
        viewportClassName="max-h-56"
      >
        <pre className="p-2 text-xs text-fg-muted">
          {formatJson(props.content) || '-'}
        </pre>
      </Scroll>
    </div>
  )
}
