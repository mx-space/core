import { useCallback, useMemo, useRef, useState } from 'react'
import type { NavigateOptions } from 'react-router'
import { useNavigate, useParams, useSearchParams } from 'react-router'

import { useI18n } from '~/i18n'
import type { CommentModel, CommentTab } from '~/models/comment'
import { CommentState } from '~/models/comment'
import { CompactPagination } from '~/ui/data/compact-pagination'
import { confirmDialog } from '~/ui/feedback/confirm'
import { FocusScope } from '~/ui/focus-scope'
import { MasterDetailShell } from '~/ui/layout/master-detail-shell'
import { useListKeyboard } from '~/ui/list-actions'
import { Scroll } from '~/ui/primitives/scroll'

import { commentsPageSize } from '../constants'
import { useCommentMutations } from '../hooks/use-comment-mutations'
import { useCommentRouteShortcuts } from '../hooks/use-comment-route-shortcuts'
import { useCommentStateActions } from '../hooks/use-comment-state-actions'
import { useCommentTabCounts } from '../hooks/use-comment-tab-counts'
import { useCommentsList } from '../hooks/use-comments-list'
import { useRegisterCommentShortcuts } from '../hooks/use-register-comment-shortcuts'
import { tabToLegacyState } from '../utils/comments'
import { AuthorFilterChip } from './AuthorFilterChip'
import {
  buildCommentActions,
  buildCommentRowActions,
} from './buildCommentActions'
import { CommentsOverview } from './CommentDetailEmpty'
import {
  CommentListSkeleton,
  CommentRouteEmptyState,
  CommentsEmptyState,
} from './CommentListEmpty'
import { CommentListItem } from './CommentListItem'
import { CommentsRouteContext } from './comments-route-context'
import { CommentsPageHeader } from './CommentsPageHeader'
import { CommentsTabRow } from './CommentsTabRow'
import { SelectionBar } from './SelectionBar'

const FOCUS_SCOPE_ID = 'comments-list'

export function CommentsRouteViewContent() {
  const { t } = useI18n()
  const navigate = useNavigate()
  const params = useParams<{ id?: string }>()
  const detailId = params.id ?? null
  const [searchParams] = useSearchParams()

  const {
    author,
    comments,
    commentsQuery,
    page,
    pagination,
    refId,
    refType,
    search,
    setFilters,
    setPage,
    setTab,
    tab,
  } = useCommentsList()

  const [selectAllMode, setSelectAllMode] = useState(false)
  const [searchOpen, setSearchOpen] = useState(Boolean(search))

  const selectionClearRef = useRef<(() => void) | null>(null)
  const composerFocusRef = useRef<(() => void) | null>(null)

  const buildListUrl = useCallback(() => {
    const qs = searchParams.toString()
    return `/comments${qs ? `?${qs}` : ''}`
  }, [searchParams])

  const closeDetail = useCallback(() => {
    navigate(buildListUrl())
  }, [buildListUrl, navigate])

  const selectedTargetsRef = useRef<CommentModel[]>([])
  const legacyState = tabToLegacyState(tab)

  const {
    batchDeleteMutation,
    deleteMutation,
    markAllReadMutation,
    markReadOnOpenMutation,
    replyMutation,
  } = useCommentMutations({
    getSelectedTargets: () => selectedTargetsRef.current,
    onAfterBatchSuccess: () => selectionClearRef.current?.(),
    onAfterDeleteSuccess: () => {
      selectionClearRef.current?.()
      navigate(buildListUrl())
    },
    scope: { author, refId, refType, search, tab },
    selectAllMode,
  })

  const tabCounts = useCommentTabCounts({ refId, refType })

  const openComment = useCallback(
    (comment: CommentModel, options?: NavigateOptions) => {
      const qs = searchParams.toString()
      navigate(`/comments/${comment.id}${qs ? `?${qs}` : ''}`, options)
    },
    [navigate, searchParams],
  )

  // The list snapshot can change between an action firing and resolving (e.g.
  // mutation invalidates the cache). Keep the freshest reference so getNextOf
  // always picks the row currently before/after the actioned id.
  const commentsRef = useRef(comments)
  commentsRef.current = comments

  const getNextOf = useCallback((id: string): CommentModel | null => {
    const snapshot = commentsRef.current
    const idx = snapshot.findIndex((entry) => entry.id === id)
    if (idx < 0) return null
    return snapshot[idx + 1] ?? snapshot[idx - 1] ?? null
  }, [])

  const confirmDeleteComments = useCallback(
    async (targets: CommentModel[]) => {
      if (targets.length === 0) return
      const description =
        targets.length === 1
          ? t('comments.confirmDelete.single')
          : t('comments.confirmDelete.batch', { count: targets.length })
      const confirmed = await confirmDialog({
        description,
        destructive: true,
        title: t('common.confirmDelete'),
      })
      if (!confirmed) return
      if (targets.length === 1) {
        deleteMutation.mutate(targets[0].id)
      } else {
        batchDeleteMutation.mutate()
      }
    },
    [batchDeleteMutation, deleteMutation, t],
  )

  const markStateRef = useRef<(id: string, state: CommentState) => void>(
    () => {},
  )

  const actions = useMemo(
    () =>
      buildCommentActions(
        {
          closeDetail,
          deleteMany: confirmDeleteComments,
          getNextOf,
          markState: (id, nextState) => markStateRef.current(id, nextState),
          open: openComment,
        },
        t,
      ),
    [closeDetail, confirmDeleteComments, getNextOf, openComment, t],
  )
  const rowActions = useMemo(() => buildCommentRowActions(actions), [actions])

  const { selection } = useListKeyboard<CommentModel>({
    actions,
    getId: (comment) => comment.id,
    items: comments,
    onBeforeSelectionReset: () => setSelectAllMode(false),
    onItemFocus: (id) => {
      const comment = comments.find((c) => c.id === id)
      if (comment) openComment(comment, { replace: true })
    },
    resetOn: [tab, page, author, refId, refType, search],
    scopeId: FOCUS_SCOPE_ID,
  })
  selectionClearRef.current = selection.clear
  selectedTargetsRef.current = selection.getSelectedTargets()

  const handleTabSelect = useCallback(
    (next: CommentTab) => {
      if (next === tab) return
      setSelectAllMode(false)
      setTab(next)
    },
    [setTab, tab],
  )

  const changeFilters = useCallback(
    (patch: Parameters<typeof setFilters>[0]) => {
      setSelectAllMode(false)
      setFilters(patch)
    },
    [setFilters],
  )

  const applySourceFilter = useCallback(
    (comment: CommentModel) =>
      changeFilters({
        refId: comment.ref?.id ? String(comment.ref.id) : undefined,
        refType: comment.refType,
      }),
    [changeFilters],
  )

  const handleSearch = useCallback(
    (value: string) => changeFilters({ search: value || undefined }),
    [changeFilters],
  )

  const selectedCount = selectAllMode
    ? (pagination?.total ?? 0)
    : selection.size
  const hasSelection = selectedCount > 0
  const totalAvailable = pagination?.total ?? 0
  const unreadCount = tabCounts.counts?.unread ?? 0

  const stateActions = useCommentStateActions({
    comments,
    listKey: searchParams.toString(),
    scope: { author, refId, refType, search, tab },
    selectAllMode,
    selectedCount,
    selection,
    setSelectAllMode,
  })
  markStateRef.current = stateActions.markOne

  const confirmBatchDelete = () => {
    if (!hasSelection) return
    void (async () => {
      const confirmed = await confirmDialog({
        description: t('comments.confirmDelete.batch', {
          count: selectedCount,
        }),
        destructive: true,
        title: t('common.confirmDelete'),
      })
      if (!confirmed) return
      batchDeleteMutation.mutate()
    })()
  }

  const confirmMarkAllRead = () => {
    if (unreadCount === 0) return
    void (async () => {
      const confirmed = await confirmDialog({
        confirmText: t('comments.markAllRead.action'),
        description: t('comments.markAllRead.description', {
          count: unreadCount,
        }),
        title: t('comments.markAllRead.title'),
      })
      if (!confirmed) return
      markAllReadMutation.mutate({ refId, refType })
    })()
  }

  const refreshAll = () => {
    void commentsQuery.refetch()
    void tabCounts.invalidate()
  }

  useCommentRouteShortcuts({
    focusComposer: () => composerFocusRef.current?.(),
    focusSearch: () => setSearchOpen(true),
    navigateTab: handleTabSelect,
  })
  useRegisterCommentShortcuts()

  const routeContextValue = useMemo(
    () => ({
      currentState: legacyState,
      onBack: closeDetail,
      onDelete: (comment: CommentModel) => {
        void confirmDeleteComments([comment])
      },
      onReply: (id: string, text: string) =>
        replyMutation.mutateAsync({ id, text }),
      onStateChange: (id: string, nextState: CommentState) =>
        markStateRef.current(id, nextState),
      markReadQuietly: (id: string) => markReadOnOpenMutation.mutate(id),
      registerComposerFocus: (handler: (() => void) | null) => {
        composerFocusRef.current = handler
      },
      replyPending: replyMutation.isPending,
    }),
    [
      markReadOnOpenMutation,
      closeDetail,
      confirmDeleteComments,
      legacyState,
      replyMutation,
    ],
  )

  const sourceLabelFromComments = useMemo(() => {
    if (!refId) return undefined
    const match = comments.find(
      (entry) => entry.ref?.id != null && String(entry.ref.id) === refId,
    )
    const title = match?.ref?.title
    return typeof title === 'string' && title.length > 0 ? title : undefined
  }, [comments, refId])

  const hasFilters = Boolean(author || refId || refType || search)
  const datasetEmpty =
    !hasFilters && tabCounts.counts?.all === 0 && comments.length === 0

  const pageHeader = (
    <CommentsPageHeader
      count={tabCounts.counts?.all}
      isRefreshing={commentsQuery.isFetching}
      markAllReadPending={markAllReadMutation.isPending}
      onMarkAllRead={datasetEmpty ? undefined : confirmMarkAllRead}
      onRefresh={refreshAll}
      unreadCount={unreadCount}
    />
  )

  return (
    <CommentsRouteContext.Provider value={routeContextValue}>
      <MasterDetailShell
        defaultSize={480}
        detailScopeId={`${FOCUS_SCOPE_ID}-detail`}
        empty={
          datasetEmpty ? (
            <CommentsEmptyState onRefresh={refreshAll} />
          ) : undefined
        }
        emptyDetail={
          <CommentsOverview
            activeTab={tab}
            counts={tabCounts.counts}
            onSelectTab={handleTabSelect}
          />
        }
        header={
          datasetEmpty ? (
            pageHeader
          ) : (
            <>
              {pageHeader}
              <CommentsTabRow
                activeTab={tab}
                counts={tabCounts.counts}
                onFiltersChange={changeFilters}
                onSearch={handleSearch}
                onSearchOpenChange={setSearchOpen}
                onSelect={handleTabSelect}
                refId={refId}
                refType={refType}
                search={search}
                searchOpen={searchOpen}
                sourceLabel={sourceLabelFromComments}
                total={pagination?.total}
              />
            </>
          )
        }
        list={
          <FocusScope
            className="outline-hidden flex h-full min-h-0 flex-col"
            id={FOCUS_SCOPE_ID}
          >
            {author || hasSelection ? (
              <div className="shrink-0 border-b border-border bg-surface-card">
                {author ? (
                  <AuthorFilterChip
                    author={author}
                    onClear={() => changeFilters({ author: undefined })}
                  />
                ) : null}

                {hasSelection ? (
                  <SelectionBar
                    canMarkJunk={tab !== 'junk'}
                    canMarkRead={tab !== 'read'}
                    isAllPageMode={selectAllMode}
                    onClear={() => selection.clear()}
                    onDelete={confirmBatchDelete}
                    onMarkJunk={() =>
                      stateActions.markSelection(CommentState.Junk)
                    }
                    onMarkRead={() =>
                      stateActions.markSelection(CommentState.Read)
                    }
                    onSelectAllAcrossPages={
                      pagination && pagination.totalPages > 1
                        ? () => setSelectAllMode(true)
                        : undefined
                    }
                    selectedCount={selectedCount}
                    totalAvailable={totalAvailable}
                  />
                ) : null}
              </div>
            ) : null}

            {comments.length === 0 && !commentsQuery.isLoading ? (
              <div className="flex flex-1 items-center justify-center p-6">
                <CommentRouteEmptyState
                  hasFilters={hasFilters}
                  onAction={() => handleTabSelect('all')}
                  onClearFilters={() =>
                    changeFilters({
                      author: undefined,
                      refId: undefined,
                      refType: undefined,
                      search: undefined,
                    })
                  }
                  searchTerm={search}
                  sourceLabel={sourceLabelFromComments}
                  tab={tab}
                />
              </div>
            ) : (
              <Scroll className="flex-1">
                {commentsQuery.isLoading && comments.length === 0 ? (
                  <CommentListSkeleton />
                ) : (
                  comments.map((comment) => (
                    <CommentListItem
                      actions={rowActions}
                      checked={selection.isSelected(comment.id)}
                      comment={comment}
                      currentFilter={legacyState}
                      cursor={selection.isCursor(comment.id)}
                      isDetailTarget={detailId === comment.id}
                      key={comment.id}
                      onCheck={() => selection.toggleWithAnchor(comment.id)}
                      onSelect={(mode) => {
                        if (mode === 'range') selection.selectRange(comment.id)
                        else if (mode === 'toggle')
                          selection.toggleWithAnchor(comment.id)
                        else {
                          selection.setCursor(comment.id)
                          openComment(comment)
                        }
                      }}
                      onSourceFilter={applySourceFilter}
                      selected={selection.isSelected(comment.id)}
                    />
                  ))
                )}
              </Scroll>
            )}

            {pagination && pagination.totalPages > 1 ? (
              <div className="flex shrink-0 items-center justify-end border-t border-border px-4 py-2">
                <CompactPagination
                  onPageChange={(next) => setPage(next)}
                  onPageSizeChange={() => {}}
                  page={pagination.page}
                  pageCount={pagination.totalPages}
                  pageSize={commentsPageSize}
                  pageSizes={[commentsPageSize]}
                />
              </div>
            ) : null}
          </FocusScope>
        }
      />
    </CommentsRouteContext.Provider>
  )
}
