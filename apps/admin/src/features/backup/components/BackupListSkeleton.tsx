export function BackupListSkeleton() {
  return (
    <div className="animate-pulse">
      {[1, 2, 3, 4].map((index) => (
        <div
          className="flex items-center gap-3 border-b border-border px-4 py-3"
          key={index}
        >
          <div className="size-4 rounded bg-surface-inset" />
          <div className="size-8 rounded bg-surface-inset" />
          <div className="min-w-0 flex-1">
            <div className="h-4 w-48 rounded bg-surface-inset" />
            <div className="mt-2 h-3 w-16 rounded bg-surface-inset" />
          </div>
        </div>
      ))}
    </div>
  )
}
