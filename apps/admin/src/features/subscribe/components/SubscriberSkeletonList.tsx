export function SubscriberSkeletonList() {
  return (
    <div className="animate-pulse">
      {[1, 2, 3, 4, 5, 6].map((index) => (
        <div
          className="flex items-center gap-4 border-b border-border px-4 py-4 last:border-b-0"
          key={index}
        >
          <div className="size-4 rounded bg-surface-inset" />
          <div className="h-4 flex-1 rounded bg-surface-inset" />
          <div className="hidden h-4 w-32 rounded bg-surface-inset sm:block" />
          <div className="h-4 w-20 rounded bg-surface-inset" />
        </div>
      ))}
    </div>
  )
}
