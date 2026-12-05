import { useQuery } from '@tanstack/react-query'
import { ArrowUpRight } from 'lucide-react'
import { Link } from 'react-router'

import { getComments } from '~/api/comments'
import type { ReaderModel } from '~/api/readers'
import { useI18n } from '~/i18n'
import { adminQueryKeys } from '~/query/keys'
import { relativeTimeFromNow } from '~/utils/time'

import { readerCommentsPath } from './buildReaderActions'

const RECENT_COMMENT_COUNT = 5

export function ReaderCommentsBlock(props: { reader: ReaderModel }) {
  const { format, t } = useI18n()
  const email = props.reader.email
  const params = {
    author: email ?? undefined,
    page: 1,
    size: RECENT_COMMENT_COUNT,
    state: 'all' as const,
    tab: 'all' as const,
  }
  const commentsQuery = useQuery({
    enabled: Boolean(email),
    queryFn: () => getComments(params),
    queryKey: adminQueryKeys.comments.list(params),
  })
  const comments = commentsQuery.data?.data ?? []
  const total = commentsQuery.data?.pagination.total ?? 0

  return (
    <section className="flex flex-col gap-3" data-testid="reader-comments">
      <h3 className="text-xs font-semibold uppercase tracking-wide text-fg-subtle">
        {t('readers.detail.section.comments')}
      </h3>
      {!email ? (
        <p className="text-sm text-fg-subtle">
          {t('readers.comments.noEmail')}
        </p>
      ) : commentsQuery.isLoading ? (
        <div className="h-16 animate-pulse rounded-md bg-surface-inset" />
      ) : comments.length === 0 ? (
        <p className="text-sm text-fg-subtle">{t('readers.comments.empty')}</p>
      ) : (
        <ul className="divide-y divide-border rounded-md border border-border">
          {comments.map((comment) => (
            <li key={comment.id}>
              <Link
                className="flex flex-col gap-0.5 px-3 py-2 hover:bg-surface-inset"
                to={`/comments/${comment.id}?tab=all&author=${encodeURIComponent(email)}`}
              >
                <span className="line-clamp-2 text-sm text-fg">
                  {comment.text}
                </span>
                <span className="truncate text-xs text-fg-subtle">
                  {comment.ref?.title ? `${comment.ref.title} · ` : ''}
                  {relativeTimeFromNow(comment.createdAt)}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
      {email && total > 0 ? (
        <Link
          className="inline-flex items-center gap-1 self-start text-xs text-accent hover:underline"
          to={readerCommentsPath(email)}
        >
          {t('readers.comments.viewAll', { count: format.number(total) })}
          <ArrowUpRight aria-hidden="true" className="size-3" />
        </Link>
      ) : null}
    </section>
  )
}
