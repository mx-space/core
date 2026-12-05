import type { LucideIcon } from 'lucide-react'
import {
  CheckCheck,
  Inbox,
  Lock,
  MessageCircleReply,
  MessageSquare,
  RefreshCw,
  ShieldAlert,
} from 'lucide-react'

import { useI18n } from '~/i18n'
import type { TranslationKey } from '~/i18n/types'
import type { CommentTab } from '~/models/comment'
import { EmptyState } from '~/ui/patterns/EmptyState'
import { Button } from '~/ui/primitives/button'

export function CommentListSkeleton() {
  return (
    <div className="space-y-2 p-4" data-testid="comments-list-skeleton">
      {[0, 1, 2].map((idx) => (
        <div
          className="flex animate-pulse gap-3 rounded-md bg-surface-inset p-3"
          key={idx}
        >
          <div className="size-8 shrink-0 rounded-full bg-surface-card" />
          <div className="flex min-w-0 flex-1 flex-col gap-2">
            <div className="h-3 w-2/5 rounded bg-surface-card" />
            <div className="h-3 w-4/5 rounded bg-surface-card" />
            <div className="h-3 w-3/5 rounded bg-surface-card" />
          </div>
        </div>
      ))}
    </div>
  )
}

interface TabEmptyMeta {
  icon: LucideIcon
  titleKey: TranslationKey
  descriptionKey: TranslationKey
  actionKey?: TranslationKey
}

const TAB_EMPTY_META: Record<CommentTab, TabEmptyMeta> = {
  unread: {
    actionKey: 'comments.empty.unread.action',
    descriptionKey: 'comments.empty.unread.description',
    icon: Inbox,
    titleKey: 'comments.empty.unread.title',
  },
  awaiting: {
    descriptionKey: 'comments.empty.awaiting.description',
    icon: MessageCircleReply,
    titleKey: 'comments.empty.awaiting.title',
  },
  whispers: {
    descriptionKey: 'comments.empty.whispers.description',
    icon: Lock,
    titleKey: 'comments.empty.whispers.title',
  },
  read: {
    descriptionKey: 'comments.empty.read.description',
    icon: CheckCheck,
    titleKey: 'comments.empty.read.title',
  },
  junk: {
    descriptionKey: 'comments.empty.junk.description',
    icon: ShieldAlert,
    titleKey: 'comments.empty.junk.title',
  },
  all: {
    descriptionKey: 'comments.empty.all.description',
    icon: MessageSquare,
    titleKey: 'comments.empty.all.title',
  },
}

export function CommentRouteEmptyState(props: {
  hasFilters: boolean
  onAction?: () => void
  onClearFilters: () => void
  searchTerm?: string
  sourceLabel?: string
  tab: CommentTab
}) {
  const { t } = useI18n()
  if (props.hasFilters) {
    const queryEcho = props.searchTerm
      ? t('comments.empty.filtered.searchEcho', { query: props.searchTerm })
      : props.sourceLabel
        ? t('comments.empty.filtered.sourceEcho', { source: props.sourceLabel })
        : t('comments.empty.filtered.description')
    return (
      <EmptyState
        action={
          <Button onClick={props.onClearFilters} type="button" variant="subtle">
            {t('comments.empty.filtered.action')}
          </Button>
        }
        className="max-w-sm"
        description={queryEcho}
        icon={MessageSquare}
        title={t('comments.empty.filtered.title')}
      />
    )
  }
  const meta = TAB_EMPTY_META[props.tab]
  return (
    <div data-testid={`comments-empty-${props.tab}`}>
      <EmptyState
        action={
          meta.actionKey ? (
            <Button onClick={props.onAction} type="button" variant="subtle">
              {t(meta.actionKey)}
            </Button>
          ) : undefined
        }
        className="max-w-sm"
        description={t(meta.descriptionKey)}
        icon={meta.icon}
        title={t(meta.titleKey)}
      />
    </div>
  )
}

export function CommentsEmptyState(props: { onRefresh: () => void }) {
  const { t } = useI18n()
  return (
    <div
      className="flex h-full items-center justify-center p-6"
      data-testid="comments-empty-dataset"
    >
      <EmptyState
        action={
          <Button onClick={props.onRefresh} type="button" variant="subtle">
            <RefreshCw aria-hidden="true" className="size-3.5" />
            {t('common.refresh')}
          </Button>
        }
        className="max-w-sm"
        description={t('comments.empty.all.description')}
        icon={MessageSquare}
        title={t('comments.empty.all.title')}
      />
    </div>
  )
}
