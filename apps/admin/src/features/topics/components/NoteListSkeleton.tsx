export function NoteListSkeleton() {
  return (
    <div className="space-y-2">
      {Array.from({ length: 4 }).map((_, index) => (
        <div
          className="h-12 animate-pulse rounded bg-surface-inset"
          key={index}
        />
      ))}
    </div>
  )
}
