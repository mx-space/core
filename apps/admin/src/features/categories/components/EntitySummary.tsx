import { Hash } from 'lucide-react'
import type { ReactNode } from 'react'

export function EntitySummary(props: {
  countLabel: string
  icon: ReactNode
  meta?: string
  title: string
}) {
  return (
    <section className="mb-6 flex items-start gap-4 rounded border border-border bg-surface-inset p-4">
      <div className="flex size-12 shrink-0 items-center justify-center rounded bg-surface-card text-fg-muted">
        {props.icon}
      </div>
      <div className="min-w-0">
        <h3 className="truncate text-lg font-semibold text-fg">
          {props.title}
        </h3>
        {props.meta ? (
          <p className="mt-1 inline-flex items-center gap-1 font-mono text-xs text-fg-subtle">
            <Hash aria-hidden="true" className="size-3" />
            {props.meta}
          </p>
        ) : null}
        <p className="mt-2 text-xs text-fg-subtle">{props.countLabel}</p>
      </div>
    </section>
  )
}
