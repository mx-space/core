export function ReadersListSkeleton() {
  return (
    <div className="divide-y divide-border">
      {Array.from({ length: 3 }).map((_, index) => (
        <div className="flex items-center gap-3 px-4 py-3" key={index}>
          <div className="size-10 shrink-0 animate-pulse rounded-full bg-surface-inset" />
          <div className="min-w-0 flex-1">
            <div className="h-4 w-1/3 animate-pulse rounded bg-surface-inset" />
            <div className="mt-2 h-3 w-2/3 animate-pulse rounded bg-surface-inset" />
          </div>
        </div>
      ))}
    </div>
  )
}
