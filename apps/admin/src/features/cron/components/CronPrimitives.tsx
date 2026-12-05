import type { LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'

import { EmptyState } from '~/ui/patterns/EmptyState'

export function DefinitionSkeleton() {
  return (
    <div className="space-y-3 px-4 py-4">
      {Array.from({ length: 3 }).map((_, index) => (
        <div
          className="h-11 animate-pulse rounded bg-surface-inset"
          key={index}
        />
      ))}
    </div>
  )
}

export function CenteredEmpty(props: {
  action?: ReactNode
  icon: LucideIcon
  title: ReactNode
}) {
  return (
    <div className="flex h-full min-h-72 items-center justify-center px-6">
      <EmptyState action={props.action} icon={props.icon} title={props.title} />
    </div>
  )
}
