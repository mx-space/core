import { Filter } from 'lucide-react'
import { useMemo, useState } from 'react'

import type { CommentRefType } from '~/api/comments'
import { useI18n } from '~/i18n'
import type { CommentTab, CommentTabCounts } from '~/models/comment'
import { PageTabRow } from '~/ui/layout/page-tab-row'
import { Popover } from '~/ui/overlay/popover'
import { ExpandableSearch } from '~/ui/patterns/ExpandableSearch'
import { TabList } from '~/ui/patterns/TabList'
import { cn } from '~/utils/cn'

import { CommentFilterPanel } from './CommentFilterPanel'
import type { RefTypeFilter } from './FilterStrip'

const TAB_ORDER: ReadonlyArray<CommentTab> = [
  'all',
  'unread',
  'awaiting',
  'whispers',
  'read',
  'junk',
]

export interface CommentsTabRowProps {
  activeTab: CommentTab
  counts?: CommentTabCounts
  onSelect: (tab: CommentTab) => void
  search?: string
  onSearch: (value: string) => void
  searchOpen: boolean
  onSearchOpenChange: (open: boolean) => void
  refId?: string
  refType?: CommentRefType
  sourceLabel?: string
  total?: number
  onFiltersChange: (patch: { refId?: string; refType?: CommentRefType }) => void
}

export function CommentsTabRow(props: CommentsTabRowProps) {
  const { t } = useI18n()
  const [filterOpen, setFilterOpen] = useState(false)
  const filterActive = Boolean(props.refType || props.refId)

  const tabs = useMemo(
    () =>
      TAB_ORDER.map((key) => ({
        count: props.counts?.[key],
        key,
        label: t(`comments.tab.${key}` as const),
      })),
    [props.counts, t],
  )

  return (
    <PageTabRow
      trailing={
        <>
          <Popover onOpenChange={setFilterOpen} open={filterOpen}>
            <Popover.Trigger
              aria-label={t('comments.filter.label')}
              className={cn(
                'relative inline-flex size-8 items-center justify-center rounded-sm text-fg-muted transition-colors hover:bg-surface-inset hover:text-fg',
                'focus-visible:outline-hidden focus-visible:ring-[3px] focus-visible:ring-accent/15',
                filterActive && 'text-accent',
              )}
              data-testid="comments-topbar-filter"
              type="button"
            >
              <Filter aria-hidden="true" className="size-4" />
              {filterActive ? (
                <span
                  aria-hidden="true"
                  className="absolute right-1.5 top-1.5 size-1.5 rounded-full bg-accent"
                />
              ) : null}
            </Popover.Trigger>
            <Popover.Content
              align="end"
              className="p-3"
              sideOffset={6}
              width="auto"
            >
              <CommentFilterPanel
                onClearSource={
                  props.refId
                    ? () => props.onFiltersChange({ refId: undefined })
                    : undefined
                }
                onRefTypeChange={(next: RefTypeFilter) =>
                  props.onFiltersChange({
                    refId: undefined,
                    refType: next === 'all' ? undefined : next,
                  })
                }
                onSourceClear={() =>
                  props.onFiltersChange({ refId: undefined })
                }
                onSourceSelect={(source) =>
                  props.onFiltersChange({
                    refId: source.id,
                    refType: source.type,
                  })
                }
                refId={props.refId}
                refType={props.refType ?? 'all'}
                sourceLabel={props.sourceLabel}
                sourceRefType={props.refType}
                total={props.total}
              />
            </Popover.Content>
          </Popover>
          <div className={cn('flex items-center', props.searchOpen && 'w-56')}>
            <ExpandableSearch
              ariaLabel={t('comments.search.openLabel')}
              initialValue={props.search}
              onOpenChange={props.onSearchOpenChange}
              onSearch={props.onSearch}
              open={props.searchOpen}
              placeholder={t('comments.search.placeholder')}
              testidPrefix="comments-search"
            />
          </div>
        </>
      }
    >
      <div
        className="flex h-10 min-w-0 flex-1 items-stretch"
        data-testid="comments-topbar"
      >
        <TabList<CommentTab>
          activeKey={props.activeTab}
          ariaLabel={t('comments.filter.label')}
          items={tabs}
          onSelect={props.onSelect}
          testidPrefix="comments-tab"
        />
      </div>
    </PageTabRow>
  )
}
