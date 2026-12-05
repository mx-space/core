import type { ReactNode } from 'react'

export function Field(props: { children: ReactNode; label: string }) {
  return (
    <div className="min-w-0 space-y-1">
      <div className="text-xs text-fg-subtle">{props.label}</div>
      <div className="text-fg">{props.children}</div>
    </div>
  )
}
