import type { ReactNode } from 'react'

import { Badge } from '~/ui/primitives/badge'
import { cn } from '~/utils/cn'

export function FieldShell(props: { children: ReactNode; label: string }) {
  return (
    <label className="grid gap-1.5 text-sm">
      <span className="font-medium text-fg-muted">{props.label}</span>
      {props.children}
    </label>
  )
}

export function EmptyState(props: { icon: ReactNode; label: string }) {
  return (
    <div className="flex min-h-60 flex-col items-center justify-center px-4 text-center">
      <div className="text-fg-subtle/50">{props.icon}</div>
      <p className="mt-3 text-sm text-fg-subtle">{props.label}</p>
    </div>
  )
}

export function SettingsSkeleton() {
  return (
    <SettingsSection>
      <div className="space-y-3">
        {Array.from({ length: 6 }).map((_, index) => (
          <div
            className="h-9 animate-pulse rounded bg-surface-inset"
            key={index}
          />
        ))}
      </div>
    </SettingsSection>
  )
}

export function SmallBadge(props: { children: ReactNode }) {
  return (
    <Badge size="sm" variant="soft">
      {props.children}
    </Badge>
  )
}

export function SettingsSection(props: {
  actions?: ReactNode
  children?: ReactNode
  className?: string
  description?: ReactNode
  dirty?: boolean
  title?: ReactNode
}) {
  const hasHeader = Boolean(props.title || props.description || props.actions)
  return (
    <section className={cn('space-y-4', props.className)}>
      {hasHeader ? (
        <header className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className="inline-flex items-center gap-2 text-base font-medium text-fg">
              {props.title}
              {props.dirty ? (
                <span
                  aria-label="unsaved"
                  className="size-1.5 shrink-0 rounded-full bg-warning"
                />
              ) : null}
            </h2>
            {props.description ? (
              <p className="mt-1 text-xs text-fg-subtle">{props.description}</p>
            ) : null}
          </div>
          {props.actions ? (
            <div className="flex shrink-0 items-center gap-2">
              {props.actions}
            </div>
          ) : null}
        </header>
      ) : null}
      {props.children}
    </section>
  )
}
