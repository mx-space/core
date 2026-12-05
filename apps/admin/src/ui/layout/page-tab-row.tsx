import type { ReactNode } from 'react'

import { cn } from '~/utils/cn'

export function PageTabRow(props: {
  children: ReactNode
  className?: string
  trailing?: ReactNode
}) {
  return (
    <div
      className={cn(
        'flex h-11 shrink-0 items-center gap-2 border-b border-border bg-background px-4',
        props.className,
      )}
      data-page-tab-row=""
    >
      <div className="flex min-w-0 flex-1 items-center gap-1 self-stretch overflow-x-auto">
        {props.children}
      </div>
      {props.trailing ? (
        <div className="flex shrink-0 items-center gap-2">{props.trailing}</div>
      ) : null}
    </div>
  )
}
