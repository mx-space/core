import type { PostModel } from '~/models/post'

import { useI18n } from '~/i18n'

import { PostListRow } from './PostListRow'

export function PostListSection(props: {
  emptyText: string
  loading: boolean
  posts: PostModel[]
  title: string
}) {
  const { t } = useI18n()
  return (
    <section>
      <div className="mb-3 flex items-center justify-between">
        <h3 className="text-sm font-medium text-fg-muted">{props.title}</h3>
        {!props.loading && props.posts.length > 0 ? (
          <span className="text-xs text-fg-subtle">
            {t('categories.section.postsCount', { count: props.posts.length })}
          </span>
        ) : null}
      </div>
      {props.loading ? (
        <div className="space-y-2">
          {Array.from({ length: 4 }).map((_, index) => (
            <div
              className="h-12 animate-pulse rounded bg-surface-inset"
              key={index}
            />
          ))}
        </div>
      ) : props.posts.length === 0 ? (
        <p className="rounded border border-dashed border-border bg-surface-inset px-4 py-6 text-center text-sm text-fg-subtle">
          {props.emptyText}
        </p>
      ) : (
        <div className="overflow-hidden rounded border border-border">
          {props.posts.map((post) => (
            <PostListRow key={post.id} post={post} />
          ))}
        </div>
      )}
    </section>
  )
}
