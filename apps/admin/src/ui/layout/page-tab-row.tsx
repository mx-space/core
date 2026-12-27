import type { ReactNode } from 'react'

import { cn } from '~/utils/cn'

export function PageTabRow(props: {
  children: ReactNode
  className?: string
  trailing?: ReactNode
  trailingClassName?: string
}) {
  return (
    <div
      className={cn(
        'flex min-h-11 shrink-0 flex-wrap items-center gap-x-2 border-b border-border bg-background px-4',
        props.className,
      )}
      data-page-tab-row=""
    >
      {/* Tabs keep their natural width (capped to the row) and never get squeezed;
          when tabs and trailing do not fit on one line, trailing wraps below,
          left-aligned with the tabs. On one line the growing tabs push it right. */}
      <div className="flex h-11 min-w-0 max-w-full flex-[1_0_auto] items-center gap-1 overflow-x-auto">
        {props.children}
      </div>
      {props.trailing ? (
        <div
          className={cn(
            'flex max-w-full flex-wrap items-center gap-2 py-1',
            props.trailingClassName,
          )}
        >
          {props.trailing}
        </div>
      ) : null}
    </div>
  )
}
