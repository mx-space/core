import { ChevronRight } from 'lucide-react'
import type { ReactNode } from 'react'

import { cn } from '~/utils/cn'

export function StepIcon({ children }: { children: ReactNode }) {
  return (
    <span className="relative flex size-4 shrink-0 items-center justify-center bg-background text-fg-subtle">
      {children}
    </span>
  )
}

export function StepChevron({ open }: { open: boolean }) {
  return (
    <ChevronRight
      aria-hidden="true"
      className={cn(
        'size-3.5 shrink-0 text-fg-subtle transition-transform group-hover:text-fg',
        open && 'rotate-90',
      )}
    />
  )
}

export function DetailBlock(props: {
  label: string
  text: string
  tone?: 'error'
}) {
  return (
    <div className="min-w-0">
      <div className="mb-0.5 text-sm text-fg-subtle">{props.label}</div>
      <pre
        className={cn(
          'm-0 max-h-48 overflow-auto whitespace-pre-wrap break-all rounded-xs px-2.5 py-2 font-mono text-sm leading-relaxed',
          props.tone === 'error'
            ? 'bg-danger-soft text-danger'
            : 'bg-surface-inset text-fg-muted',
        )}
      >
        {props.text}
      </pre>
    </div>
  )
}
