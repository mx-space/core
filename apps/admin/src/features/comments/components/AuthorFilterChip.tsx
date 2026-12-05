import { X } from 'lucide-react'

import { useI18n } from '~/i18n'

export function AuthorFilterChip(props: {
  author: string
  onClear: () => void
}) {
  const { t } = useI18n()
  return (
    <div className="flex items-center gap-2 border-t border-border px-3 py-1.5 text-xs">
      <span className="text-fg-subtle">{t('comments.filter.authorLabel')}</span>
      <span
        className="inline-flex h-6 items-center gap-1 rounded-full bg-accent-soft px-2.5 font-medium text-accent"
        data-testid="comments-author-chip"
      >
        <span className="max-w-[14rem] truncate">{props.author}</span>
        <button
          aria-label={t('comments.filter.clearAuthor')}
          className="inline-flex size-4 items-center justify-center rounded-full hover:bg-accent/15 focus-visible:outline-hidden focus-visible:ring-[3px] focus-visible:ring-accent/15"
          onClick={props.onClear}
          type="button"
        >
          <X aria-hidden="true" className="size-3" />
        </button>
      </span>
    </div>
  )
}
