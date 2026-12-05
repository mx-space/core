import { useMutation, useQueryClient } from '@tanstack/react-query'
import { MessageSquare, RefreshCw } from 'lucide-react'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { useNavigate, useParams } from 'react-router'
import { toast } from 'sonner'

import type { CommentUploadFile, CommentUploadStatus } from '~/api/files'
import { deleteCommentUpload } from '~/api/files'
import { useI18n } from '~/i18n'
import { CompactPagination } from '~/ui/data/compact-pagination'
import { confirmDialog } from '~/ui/feedback/confirm'
import { FocusScope } from '~/ui/focus-scope'
import { MasterDetailShell } from '~/ui/layout/master-detail-shell'
import { PageHeader } from '~/ui/layout/page-layout'
import { PageTabRow } from '~/ui/layout/page-tab-row'
import { useListKeyboard } from '~/ui/list-actions'
import { TabList } from '~/ui/patterns/TabList'
import { Button } from '~/ui/primitives/button'
import { Scroll } from '~/ui/primitives/scroll'

import {
  commentStatusOptions,
  FILES_PAGE_SIZE,
  filesQueryKey,
} from '../constants'
import { useCommentImagesList } from '../hooks/useCommentImagesList'
import { useFileListNavigation } from '../hooks/useFileListNavigation'
import { useFileSearch } from '../hooks/useFileSearch'
import { useSearchTermParam } from '../hooks/useSearchTermParam'
import type { FileRowItem } from '../utils/adapters'
import { adaptCommentUpload } from '../utils/adapters'
import { buildFileRowActions } from '../utils/file-row-actions'
import { getErrorMessage } from '../utils/format'
import { CommentImagesRouteContext } from './comment-images-route-context'
import { FileListEmpty, FilePageEmpty } from './FileListEmpty'
import { FileListRow } from './FileListRow'
import { FileListSkeleton } from './FileListSkeleton'
import { FileOverview } from './FileOverview'
import { FilePreviewLightbox } from './FilePreviewLightbox'
import { FileSearchField } from './FileSearchField'

const FOCUS_SCOPE_ID = 'comment-images-list'

export function CommentImagesPage() {
  const { t } = useI18n()
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  const params = useParams<{ id?: string }>()
  const detailId = params.id ?? null
  const {
    comments,
    commentsQuery,
    page,
    pageCount,
    setPage,
    setStatus,
    status,
    total,
  } = useCommentImagesList()
  const [searchQuery, setSearchQuery] = useSearchTermParam()
  const { closeDetail, openItem } = useFileListNavigation(
    '/files/comment-images',
  )
  const [preview, setPreview] = useState<null | { name: string; url: string }>(
    null,
  )

  const commentStatusLabels: Record<
    Exclude<CommentUploadStatus, ''>,
    string
  > = {
    active: t('files.commentStatus.active'),
    detached: t('files.commentStatus.detached'),
    pending: t('files.commentStatus.pending'),
  }

  const adapted = useMemo(
    () =>
      comments.map((item) => adaptCommentUpload(item, t, commentStatusLabels)),
    [comments, t],
  )
  const fileSearch = useFileSearch(adapted)
  const filtered = fileSearch.items

  useEffect(() => {
    if (fileSearch.query !== searchQuery) fileSearch.setQuery(searchQuery)
  }, [searchQuery])

  const deleteMutation = useMutation({
    mutationFn: deleteCommentUpload,
    onError: (error: unknown) =>
      toast.error(getErrorMessage(error, t('files.toast.deleteFailed'))),
    onSuccess: async (result) => {
      if (result.storageRemoved) {
        toast.success(t('files.toast.commentDeletedWithStorage'))
      } else {
        toast.warning(t('files.toast.commentDeletedStorageFailed'))
      }
      closeDetail()
      await queryClient.invalidateQueries({ queryKey: filesQueryKey })
    },
  })

  const confirmAndDelete = useCallback(
    async (item: FileRowItem<CommentUploadFile>) => {
      const ok = await confirmDialog({
        destructive: true,
        title: t('files.confirmDeleteNamed', { name: item.name }),
      })
      if (!ok) return
      deleteMutation.mutate(item.id)
    },
    [deleteMutation, t],
  )

  const actions = useMemo(
    () =>
      buildFileRowActions<CommentUploadFile>({
        onDelete: (item) => void confirmAndDelete(item),
        onOpen: (item) => openItem(item),
        t,
      }),
    [t, openItem, confirmAndDelete],
  )

  const { selection } = useListKeyboard<FileRowItem<CommentUploadFile>>({
    actions,
    getId: (item) => item.id,
    items: filtered,
    onItemFocus: (id) => {
      const item = filtered.find((entry) => entry.id === id)
      if (item) openItem(item, { replace: true })
    },
    resetOn: [status, page, searchQuery],
    scopeId: FOCUS_SCOPE_ID,
  })

  const selectStatus = (next: CommentUploadStatus) => {
    setStatus(next)
    setPage(1)
    const sp = new URLSearchParams()
    if (next) sp.set('status', next)
    if (searchQuery) sp.set('q', searchQuery)
    const qs = sp.toString()
    navigate(`/files/comment-images${qs ? `?${qs}` : ''}`, { replace: true })
  }

  const isEmpty =
    !commentsQuery.isLoading &&
    status === '' &&
    total === 0 &&
    adapted.length === 0

  const ctxValue = useMemo(
    () => ({
      status,
      page,
      statusLabels: commentStatusLabels,
      deleteDisabled: deleteMutation.isPending,
      onBack: closeDetail,
      onDelete: (item: FileRowItem<CommentUploadFile>) =>
        void confirmAndDelete(item),
      onOpenPreview: (next: { name: string; url: string }) => setPreview(next),
    }),
    [status, page, deleteMutation.isPending, closeDetail, confirmAndDelete, t],
  )

  const header = (
    <>
      <PageHeader
        actions={[
          {
            disabled: commentsQuery.isFetching,
            icon: RefreshCw,
            iconOnly: true,
            kind: 'button',
            label: t('files.action.refresh'),
            onClick: () => void commentsQuery.refetch(),
          },
        ]}
        count={total}
      />
      {isEmpty ? null : (
        <PageTabRow
          trailing={
            <FileSearchField onChange={setSearchQuery} value={searchQuery} />
          }
        >
          <TabList
            activeKey={status}
            ariaLabel={t('files.commentImages.filterAria')}
            items={commentStatusOptions.map((option) => ({
              key: option.value,
              label: t(option.labelKey),
            }))}
            onSelect={selectStatus}
          />
        </PageTabRow>
      )}
    </>
  )

  return (
    <CommentImagesRouteContext.Provider value={ctxValue}>
      <MasterDetailShell
        detailScopeId={`${FOCUS_SCOPE_ID}-detail`}
        empty={
          isEmpty ? (
            <FilePageEmpty
              action={
                <Button
                  onClick={() => navigate('/comments')}
                  type="button"
                  variant="secondary"
                >
                  <MessageSquare aria-hidden="true" className="size-4" />
                  {t('files.commentImages.viewComments')}
                </Button>
              }
              label={t('files.empty.commentImages')}
            />
          ) : undefined
        }
        emptyDetail={
          <FileOverview
            description={t('files.commentImages.description')}
            items={adapted}
            onOpen={(item) => openItem(item)}
            total={total}
          />
        }
        header={header}
        list={
          <FocusScope
            className="outline-hidden flex h-full min-h-0 flex-col"
            id={FOCUS_SCOPE_ID}
          >
            <Scroll className="flex-1">
              {commentsQuery.isLoading && adapted.length === 0 ? (
                <FileListSkeleton />
              ) : filtered.length === 0 ? (
                <FileListEmpty
                  label={
                    searchQuery
                      ? t('files.search.noMatches')
                      : t('files.empty.commentImages')
                  }
                />
              ) : (
                filtered.map((item) => (
                  <FileListRow<CommentUploadFile>
                    actions={actions}
                    cursor={selection.isCursor(item.id)}
                    isDetailTarget={detailId === item.id}
                    item={item}
                    key={item.id}
                    onSelect={(mode) => {
                      if (mode === 'range') selection.selectRange(item.id)
                      else if (mode === 'toggle')
                        selection.toggleWithAnchor(item.id)
                      else {
                        selection.setCursor(item.id)
                        openItem(item)
                      }
                    }}
                    selected={selection.isSelected(item.id)}
                  />
                ))
              )}
            </Scroll>

            {pageCount > 1 ? (
              <div className="flex shrink-0 items-center justify-end border-t border-border px-4 py-2">
                <CompactPagination
                  onPageChange={setPage}
                  onPageSizeChange={() => undefined}
                  page={page}
                  pageCount={pageCount}
                  pageSize={FILES_PAGE_SIZE}
                  pageSizes={[FILES_PAGE_SIZE]}
                />
              </div>
            ) : null}
          </FocusScope>
        }
      />
      <FilePreviewLightbox image={preview} onClose={() => setPreview(null)} />
    </CommentImagesRouteContext.Provider>
  )
}
