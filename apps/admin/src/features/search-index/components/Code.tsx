import type { ReactNode } from 'react'

export function Code(props: { children: ReactNode; title?: string }) {
  return (
    <code
      className="block truncate rounded bg-surface-inset px-1.5 py-0.5 font-mono text-xs text-fg"
      title={props.title}
    >
      {props.children}
    </code>
  )
}
