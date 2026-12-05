import { Plus, Trash2 } from 'lucide-react'
import { useCallback, useMemo, useRef } from 'react'
import type { NavigateOptions } from 'react-router'
import { useNavigate, useParams, useSearchParams } from 'react-router'

import { ContentListSelectionBar } from '~/features/_shared/components/content-list-toolbar'
import { NotesSectionTabs } from '~/features/notes/components/NotesSectionTabs'
import { useI18n } from '~/i18n'
import type { TopicModel } from '~/models/topic'
import { CompactPagination } from '~/ui/data/compact-pagination'
import { confirmDialog } from '~/ui/feedback/confirm'
import { FocusScope } from '~/ui/focus-scope'
import { MasterDetailShell } from '~/ui/layout/master-detail-shell'
import { PageHeader } from '~/ui/layout/page-layout'
import { PageTabRow } from '~/ui/layout/page-tab-row'
import { useListKeyboard } from '~/ui/list-actions'
import { Scroll } from '~/ui/primitives/scroll'

import { topicPageSize } from '../constants'
import { useTopicMutations } from '../hooks/use-topic-mutations'
import { useTopicsList } from '../hooks/use-topics-list'
import type { TopicFormMode } from '../types/topics'
import { buildTopicActions } from './buildTopicActions'
import { ListEmpty } from './ListEmpty'
import { ListError } from './ListError'
import { TopicDetailEmpty } from './TopicDetailEmpty'
import { presentTopicForm } from './TopicFormModal'
import { TopicListSkeleton } from './TopicListSkeleton'
import { TopicRow } from './TopicRow'
import { TopicsRouteContext } from './topics-route-context'

const FOCUS_SCOPE_ID = 'topics-list'

export function TopicsRouteViewContent() {
  const { t } = useI18n()
  const navigate = useNavigate()
  const params = useParams<{ id?: string }>()
  const detailId = params.id ?? ''
  const [searchParams] = useSearchParams()
  const { page, pagination, setPage, topics, topicsQuery } = useTopicsList()

  const selectionClearRef = useRef<(() => void) | null>(null)

  const closeDetail = useCallback(() => {
    const qs = searchParams.toString()
    navigate(`/notes/topic${qs ? `?${qs}` : ''}`)
  }, [navigate, searchParams])

  const { batchDeleteMutation, deleteMutation, invalidateTopics } =
    useTopicMutations({
      onAfterDeleteSuccess: () => {
        selectionClearRef.current?.()
        closeDetail()
      },
    })

  const openTopic = useCallback(
    (topic: TopicModel, options?: NavigateOptions) => {
      const qs = searchParams.toString()
      navigate(`/notes/topic/${topic.id}${qs ? `?${qs}` : ''}`, options)
    },
    [navigate, searchParams],
  )

  const openForm = useCallback(
    async (mode: TopicFormMode) => {
      const topic = await presentTopicForm(mode)
      if (topic) {
        const qs = searchParams.toString()
        navigate(`/notes/topic/${topic.id}${qs ? `?${qs}` : ''}`)
        await invalidateTopics()
      }
    },
    [invalidateTopics, navigate, searchParams],
  )

  const confirmAndDelete = useCallback(
    async (targets: TopicModel[]) => {
      if (targets.length === 0) return
      const title =
        targets.length === 1
          ? t('topics.detail.confirmDelete', { name: targets[0].name })
          : t('topics.list.confirmBatchDelete', { count: targets.length })
      const confirmed = await confirmDialog({ destructive: true, title })
      if (!confirmed) return
      if (targets.length === 1) {
        deleteMutation.mutate(targets[0].id)
      } else {
        batchDeleteMutation.mutate(targets.map((target) => target.id))
      }
    },
    [batchDeleteMutation, deleteMutation, t],
  )

  const actions = useMemo(
    () =>
      buildTopicActions(
        {
          deleteMany: confirmAndDelete,
          open: openTopic,
        },
        t,
      ),
    [confirmAndDelete, openTopic, t],
  )

  const { selection } = useListKeyboard<TopicModel>({
    actions,
    getId: (topic) => topic.id,
    items: topics,
    onItemFocus: (id) => {
      const topic = topics.find((entry) => entry.id === id)
      if (topic) openTopic(topic, { replace: true })
    },
    resetOn: [page],
    scopeId: FOCUS_SCOPE_ID,
  })
  selectionClearRef.current = selection.clear

  const selectedCount = selection.size
  const visibleIds = topics.map((t) => t.id)
  const allVisibleSelected =
    visibleIds.length > 0 && visibleIds.every((id) => selection.isSelected(id))
  const indeterminate = selectedCount > 0 && !allVisibleSelected

  const routeContextValue = useMemo(
    () => ({
      deleting: deleteMutation.isPending,
      onBack: closeDetail,
      onDelete: (topic: TopicModel) => {
        void confirmAndDelete([topic])
      },
      onEdit: (topic: TopicModel) => {
        void openForm({ id: topic.id, kind: 'edit' })
      },
    }),
    [closeDetail, confirmAndDelete, deleteMutation.isPending, openForm],
  )

  const createTopic = () => void openForm({ kind: 'create' })
  const isEmpty =
    !topicsQuery.isLoading &&
    !topicsQuery.isError &&
    page === 1 &&
    topics.length === 0

  return (
    <TopicsRouteContext.Provider value={routeContextValue}>
      <MasterDetailShell
        detailScopeId={`${FOCUS_SCOPE_ID}-detail`}
        empty={isEmpty ? <ListEmpty onCreate={createTopic} /> : undefined}
        emptyDetail={<TopicDetailEmpty onCreate={createTopic} />}
        header={
          <>
            <PageHeader
              actions={[
                {
                  icon: Plus,
                  kind: 'button',
                  label: t('topics.empty.create'),
                  onClick: createTopic,
                  primary: true,
                },
              ]}
              count={pagination?.total}
            />
            <PageTabRow
              trailing={
                <ContentListSelectionBar
                  selection={{
                    allVisibleSelected,
                    bulkActionDisabled: batchDeleteMutation.isPending,
                    bulkActionIcon: (
                      <Trash2 aria-hidden="true" className="size-4" />
                    ),
                    bulkActionLabel: t('topics.list.bulkDelete'),
                    hasVisibleItems: topics.length > 0,
                    indeterminate,
                    onBulkAction: () =>
                      void confirmAndDelete(selection.getSelectedTargets()),
                    onToggleAllVisible: (checked) => {
                      if (checked) selection.selectAll()
                      else selection.clear()
                    },
                    selectAllLabel: t('topics.list.selectAllVisible'),
                    selectedCount,
                    selectedLabel: t('topics.list.selectedCount', {
                      count: selectedCount,
                    }),
                  }}
                />
              }
            >
              <NotesSectionTabs active="topics" />
            </PageTabRow>
          </>
        }
        list={
          <FocusScope
            className="outline-hidden flex h-full min-h-0 flex-col"
            id={FOCUS_SCOPE_ID}
          >
            <Scroll className="flex-1">
              {topicsQuery.isLoading && topics.length === 0 ? (
                <TopicListSkeleton />
              ) : topicsQuery.isError ? (
                <ListError onRetry={() => void topicsQuery.refetch()} />
              ) : (
                topics.map((topic) => (
                  <TopicRow
                    actions={actions}
                    checked={selection.isSelected(topic.id)}
                    cursor={selection.isCursor(topic.id)}
                    isDetailTarget={detailId === topic.id}
                    key={topic.id}
                    onCheck={() => selection.toggleWithAnchor(topic.id)}
                    onSelect={(mode) => {
                      if (mode === 'range') selection.selectRange(topic.id)
                      else if (mode === 'toggle')
                        selection.toggleWithAnchor(topic.id)
                      else {
                        selection.setCursor(topic.id)
                        openTopic(topic)
                      }
                    }}
                    selected={selection.isSelected(topic.id)}
                    topic={topic}
                  />
                ))
              )}
            </Scroll>

            {pagination && pagination.totalPages > 1 ? (
              <div className="flex shrink-0 items-center justify-between gap-3 border-t border-border px-4 py-3">
                <span className="text-xs tabular-nums text-fg-subtle">
                  {t('topics.notes.pageIndicator', { page: pagination.page })}
                </span>
                <CompactPagination
                  onPageChange={setPage}
                  onPageSizeChange={() => undefined}
                  page={page}
                  pageCount={pagination.totalPages}
                  pageSize={topicPageSize}
                  pageSizes={[topicPageSize]}
                />
              </div>
            ) : null}
          </FocusScope>
        }
      />
    </TopicsRouteContext.Provider>
  )
}
