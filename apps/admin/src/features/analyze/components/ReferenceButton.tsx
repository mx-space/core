import { BookOpen, ExternalLink } from 'lucide-react'

import { getReferenceUrl } from '~/api/activity'
import { cn } from '~/utils/cn'

export function ReferenceButton(props: { id?: string; title: string }) {
  const openReference = async () => {
    if (!props.id) return
    const url = await getReferenceUrl(props.id)
    if (url) window.open(url, '_blank', 'noopener,noreferrer')
  }

  return (
    <button
      className={cn(
        'inline-flex max-w-full items-center gap-1.5 truncate text-left text-sm text-fg',
        props.id ? 'hover:text-accent' : 'cursor-default text-fg-subtle',
      )}
      disabled={!props.id}
      onClick={() => {
        void openReference()
      }}
      type="button"
    >
      <BookOpen
        aria-hidden="true"
        className="size-3.5 shrink-0 text-fg-subtle"
      />
      <span className="truncate">{props.title}</span>
      {props.id ? (
        <ExternalLink
          aria-hidden="true"
          className="size-3 shrink-0 text-fg-subtle"
        />
      ) : null}
    </button>
  )
}
