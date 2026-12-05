import { NoteListSkeleton } from './NoteListSkeleton'

export function TopicDetailSkeleton() {
  return (
    <div className="animate-pulse">
      <div className="mb-6 flex items-start gap-4 rounded border border-border bg-surface-inset p-4">
        <div className="size-14 rounded bg-surface-card" />
        <div className="flex-1">
          <div className="h-5 w-40 rounded bg-surface-card" />
          <div className="mt-3 h-4 w-28 rounded bg-surface-card" />
          <div className="mt-4 h-4 w-full rounded bg-surface-card" />
        </div>
      </div>
      <NoteListSkeleton />
    </div>
  )
}
