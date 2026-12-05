export function DraftListSkeleton() {
  return (
    <div className="divide-y divide-border">
      {Array.from({ length: 8 }).map((_, index) => (
        <div className="px-4 py-3" key={index}>
          <div className="h-4 w-1/2 animate-pulse rounded bg-surface-inset" />
          <div className="mt-3 h-3 w-2/3 animate-pulse rounded bg-surface-inset" />
        </div>
      ))}
    </div>
  )
}
