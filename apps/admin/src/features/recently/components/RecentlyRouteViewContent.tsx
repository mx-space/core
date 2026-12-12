import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Pencil, Plus, Trash2 } from 'lucide-react'
import { useEffect, useRef } from 'react'
import { useSearchParams } from 'react-router'
import { toast } from 'sonner'

import { getRecentlyList } from '~/api/recently'
import {
  useCollectionInfiniteQuery,
  useEntityList,
} from '~/data/resource/hooks'
import { recentlies } from '~/data/resources/recently'
import {
  applyRecentlyEnrichment,
  removeRecentlies,
  removeRecently,
} from '~/data/resources/recently.mutations'
import { ListSelectionRow } from '~/features/_shared/components/list-selection-row'
import { useBulkDelete } from '~/features/_shared/hooks/use-bulk-delete'
import { useI18n } from '~/i18n'
import type { EnrichmentResult } from '~/models/enrichment'
import type { RecentlyModel } from '~/models/recently'
import { confirmDialog } from '~/ui/feedback/confirm'
import { FocusScope } from '~/ui/focus-scope'
import { PageHeader } from '~/ui/layout/page-layout'
import type { ListAction } from '~/ui/list-actions'
import { useListKeyboard } from '~/ui/list-actions'
import { Scroll } from '~/ui/primitives/scroll'

import {
  RECENTLY_PAGE_SIZE,
  recentlyListQueryKey,
  recentlyQueryKey,
} from '../constants'
import { presentRecentlyEditor } from './RecentlyEditorModal'
import { RecentlyListItem } from './RecentlyListItem'
import {
  RecentlyEmptyState,
  RecentlyErrorState,
  RecentlyListSkeleton,
  RecentlyLoadMore,
} from './RecentlyStates'

const FOCUS_SCOPE_ID = 'recently-list'

export function RecentlyRouteViewContent() {
  const { t } = useI18n()
  const queryClient = useQueryClient()
  const [searchParams, setSearchParams] = useSearchParams()
  const scrollContainerRef = useRef<HTMLDivElement | null>(null)
  const loadMoreRef = useRef<HTMLDivElement | null>(null)

  const recentlyQuery = useCollectionInfiniteQuery<
    RecentlyModel,
    RecentlyModel[],
    null | string
  >(recentlies, {
    getNextPageParam: (lastResult) =>
      lastResult.length >= RECENTLY_PAGE_SIZE
        ? (lastResult.at(-1)?.id ?? undefined)
        : undefined,
    initialPageParam: null as null | string,
    queryFn: (pageParam) =>
      getRecentlyList({
        before: pageParam ?? undefined,
        size: RECENTLY_PAGE_SIZE,
      }),
    queryKey: recentlyListQueryKey,
    toItems: (result) => result,
  })
  const recentlyList = useEntityList(recentlies, recentlyListQueryKey)

  const deleteMutation = useMutation({
    mutationFn: removeRecently,
    onSuccess: async () => {
      toast.success(t('recently.deleteSuccess'))
      await queryClient.invalidateQueries({ queryKey: recentlyQueryKey })
    },
  })

  const selectionClearRef = useRef<(() => void) | null>(null)
  const bulkDelete = useBulkDelete({
    onSettled: async () => {
      selectionClearRef.current?.()
      await queryClient.invalidateQueries({ queryKey: recentlyQueryKey })
    },
    remove: removeRecentlies,
  })

  const openEditor = async (item: RecentlyModel | null) => {
    const ok = await presentRecentlyEditor(item)
    if (ok) {
      await queryClient.invalidateQueries({ queryKey: recentlyQueryKey })
    }
  }

  useEffect(() => {
    if (searchParams.get('create') !== '1') return

    void openEditor(null)

    const next = new URLSearchParams(searchParams)
    next.delete('create')
    setSearchParams(next, { replace: true })
  }, [searchParams, setSearchParams])

  const updateItemEnrichment = (
    itemId: string,
    url: string,
    enrichment: EnrichmentResult,
  ) => {
    applyRecentlyEnrichment(itemId, url, enrichment)
  }

  const actions: ListAction<RecentlyModel>[] = [
    {
      icon: Pencil,
      key: 'edit',
      label: t('recently.row.edit'),
      run: ([item]) => void openEditor(item),
    },
    {
      danger: true,
      icon: Trash2,
      key: 'delete',
      label: t('recently.row.delete'),
      run: async ([item]) => {
        const ok = await confirmDialog({
          confirmText: t('recently.row.delete'),
          destructive: true,
          title: t('recently.row.delete'),
        })
        if (ok) deleteMutation.mutate(item.id)
      },
    },
  ]

  const items = recentlyList.items
  const hasNextPage = Boolean(recentlyQuery.hasNextPage)

  const { selection } = useListKeyboard<RecentlyModel>({
    actions,
    getId: (item) => item.id,
    items,
    scopeId: FOCUS_SCOPE_ID,
  })
  selectionClearRef.current = selection.clear

  useEffect(() => {
    const target = loadMoreRef.current
    const root = scrollContainerRef.current

    if (!target || !hasNextPage) return

    const observer = new IntersectionObserver(
      (entries) => {
        if (
          entries.some((entry) => entry.isIntersecting) &&
          !recentlyQuery.isFetchingNextPage
        ) {
          void recentlyQuery.fetchNextPage()
        }
      },
      { root, rootMargin: '240px' },
    )

    observer.observe(target)

    return () => observer.disconnect()
  }, [
    hasNextPage,
    recentlyQuery.fetchNextPage,
    recentlyQuery.isFetchingNextPage,
  ])

  return (
    <FocusScope
      className="outline-hidden flex h-full min-h-0 flex-col bg-background"
      id={FOCUS_SCOPE_ID}
    >
      <PageHeader
        actions={[
          {
            icon: Plus,
            kind: 'button',
            label: t('recently.action.new'),
            onClick: () => void openEditor(null),
            primary: true,
          },
        ]}
        count={
          recentlyQuery.isLoading
            ? null
            : hasNextPage
              ? `${items.length}+`
              : items.length
        }
      />

      <Scroll className="flex-1" ref={scrollContainerRef}>
        {recentlyQuery.isLoading && items.length === 0 ? (
          <RecentlyListSkeleton />
        ) : recentlyQuery.isError && items.length === 0 ? (
          <RecentlyErrorState onRetry={() => recentlyQuery.refetch()} />
        ) : items.length === 0 ? (
          <RecentlyEmptyState onCreate={() => void openEditor(null)} />
        ) : (
          <div
            aria-label={t('recently.feedAria')}
            className="mx-auto max-w-4xl divide-y divide-border"
            role="feed"
          >
            <ListSelectionRow
              deleting={bulkDelete.isPending}
              getId={(item) => item.id}
              items={items}
              onDelete={(ids) => void bulkDelete.run(ids)}
              selection={selection}
            />
            {items.map((item) => (
              <RecentlyListItem
                actions={actions}
                cursor={selection.isCursor(item.id)}
                item={item}
                key={item.id}
                onEnrichmentUpdate={(url, enrichment) =>
                  updateItemEnrichment(item.id, url, enrichment)
                }
                onSelect={(mode) => {
                  if (mode === 'range') selection.selectRange(item.id)
                  else if (mode === 'toggle')
                    selection.toggleWithAnchor(item.id)
                  else selection.setCursor(item.id)
                }}
                onSelectedChange={() => selection.toggleWithAnchor(item.id)}
                selected={selection.isSelected(item.id)}
              />
            ))}
            <RecentlyLoadMore
              hasNextPage={hasNextPage}
              isFetching={recentlyQuery.isFetchingNextPage}
              onLoadMore={() => recentlyQuery.fetchNextPage()}
              ref={loadMoreRef}
            />
          </div>
        )}
      </Scroll>
    </FocusScope>
  )
}
