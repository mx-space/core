import type { ReactNode } from 'react'

import { ListSkeleton } from './ListSkeleton'

export function ListSection(props: {
  children: ReactNode
  count: number
  loading: boolean
  title: string
}) {
  return (
    <section>
      <div className="flex h-9 items-center justify-between border-b border-border bg-surface-inset px-4">
        <h3 className="text-xs font-medium uppercase text-fg-subtle">
          {props.title}
        </h3>
        <span className="text-xs tabular-nums text-fg-subtle">
          {props.count}
        </span>
      </div>
      {props.loading ? <ListSkeleton /> : props.children}
    </section>
  )
}
