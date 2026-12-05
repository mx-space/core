import { MessageSquareOff } from 'lucide-react'

import { useI18n } from '~/i18n'
import type { CommentTab, CommentTabCounts } from '~/models/comment'
import { EmptyState } from '~/ui/patterns/EmptyState'
import { Button } from '~/ui/primitives/button'
import { cn } from '~/utils/cn'

const OVERVIEW_TABS: ReadonlyArray<CommentTab> = [
  'unread',
  'awaiting',
  'whispers',
  'read',
  'junk',
  'all',
]

export function CommentsOverview(props: {
  activeTab: CommentTab
  counts?: CommentTabCounts
  onSelectTab: (tab: CommentTab) => void
}) {
  const { format, t } = useI18n()
  return (
    <div
      className="flex h-full min-h-72 items-center justify-center p-6"
      data-testid="comments-overview"
    >
      <div className="w-full max-w-md space-y-3">
        <h2 className="text-sm font-semibold text-fg">
          {t('comments.overview.title')}
        </h2>
        <div className="grid grid-cols-3 gap-2">
          {OVERVIEW_TABS.map((tab) => (
            <button
              className={cn(
                'flex flex-col items-start gap-0.5 rounded-md border border-border bg-surface-card px-3 py-2.5 text-left transition-colors hover:bg-surface-inset',
                'focus-visible:outline-hidden focus-visible:ring-[3px] focus-visible:ring-accent/15',
                props.activeTab === tab && 'border-accent',
              )}
              data-testid={`comments-overview-${tab}`}
              key={tab}
              onClick={() => props.onSelectTab(tab)}
              type="button"
            >
              <span
                className={cn(
                  'text-lg font-semibold tabular-nums text-fg',
                  tab === 'unread' &&
                    (props.counts?.unread ?? 0) > 0 &&
                    'text-accent',
                )}
              >
                {props.counts ? format.number(props.counts[tab]) : '–'}
              </span>
              <span className="text-xs text-fg-subtle">
                {t(`comments.tab.${tab}` as const)}
              </span>
            </button>
          ))}
        </div>
      </div>
    </div>
  )
}

export function CommentDetailEmpty(props: { onBack?: () => void }) {
  const { t } = useI18n()
  return (
    <div className="flex h-full min-h-72 items-center justify-center px-4">
      <EmptyState
        action={
          props.onBack ? (
            <Button onClick={props.onBack} type="button" variant="subtle">
              {t('comments.action.backToList')}
            </Button>
          ) : undefined
        }
        icon={MessageSquareOff}
        title={t('comments.detail.unavailable')}
      />
    </div>
  )
}
