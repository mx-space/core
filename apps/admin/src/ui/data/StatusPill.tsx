import type { ReactNode } from 'react'

import { cn } from '~/utils/cn'

type Tone = 'live' | 'draft' | 'error' | 'scheduled' | 'archived' | 'pending'

const toneClasses: Record<Tone, string> = {
  live: 'bg-success-soft text-success',
  draft: 'bg-warning-soft text-warning',
  error: 'bg-danger-soft text-danger',
  scheduled: 'bg-info-soft text-info',
  archived: 'bg-surface-inset text-fg-muted',
  pending: 'bg-warning-soft text-warning',
}

export interface StatusPillProps {
  tone: Tone
  children: ReactNode
  className?: string
}

export function StatusPill({ children, className, tone }: StatusPillProps) {
  return (
    <span
      className={cn(
        'inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium',
        toneClasses[tone],
        className,
      )}
    >
      {children}
    </span>
  )
}
