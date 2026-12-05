import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Cloud, RefreshCw } from 'lucide-react'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { useNavigate, useParams } from 'react-router'
import { toast } from 'sonner'

import type { RemoteFile } from '~/api/files'
import { deleteRemoteFile } from '~/api/files'
import { useI18n } from '~/i18n'
import { CompactPagination } from '~/ui/data/compact-pagination'
import { confirmDialog } from '~/ui/feedback/confirm'
import { FocusScope } from '~/ui/focus-scope'
import { MasterDetailShell } from '~/ui/layout/master-detail-shell'
import { PageHeader } from '~/ui/layout/page-layout'
import { PageTabRow } from '~/ui/layout/page-tab-row'
import { useListKeyboard } from '~/ui/list-actions'
import { Button } from '~/ui/primitives/button'
import { Scroll } from '~/ui/primitives/scroll'

import { FILES_PAGE_SIZE, filesQueryKey } from '../constants'
import { useFileListNavigation } from '../hooks/useFileListNavigation'
import { useFileSearch } from '../hooks/useFileSearch'
import { useRemoteFilesList } from '../hooks/useRemoteFilesList'
import { useSearchTermParam } from '../hooks/useSearchTermParam'
import type { FileRowItem } from '../utils/adapters'
import { adaptRemoteFile } from '../utils/adapters'
import { buildFileRowActions } from '../utils/file-row-actions'
import { getErrorMessage } from '../utils/format'
import { FileListEmpty, FilePageEmpty } from './FileListEmpty'
import { FileListRow } from './FileListRow'
import { FileListSkeleton } from './FileListSkeleton'
import { FileOverview } from './FileOverview'
import { FilePreviewLightbox } from './FilePreviewLightbox'
import { FileSearchField } from './FileSearchField'
import { RemoteFilesRouteContext } from './remote-files-route-context'

const FOCUS_SCOPE_ID = 'remote-files-list'

export function RemoteFilesPage() {
  const { t } = useI18n()
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  const params = useParams<{ id?: string }>()
  const detailId = params.id ?? null
  const { files, page, pageCount, remoteQuery, setPage, total } =
    useRemoteFilesList()
  const [searchQuery, setSearchQuery] = useSearchTermParam()
  const { closeDetail, openItem } = useFileListNavigation('/files/remote')
  const [preview, setPreview] = useState<null | { name: string; url: string }>(
    null,
  )

  const adapted = useMemo(
    () => files.map((item) => adaptRemoteFile(item, t)),
    [files, t],
  )
  const fileSearch = useFileSearch(adapted)
  const filtered = fileSearch.items

  useEffect(() => {
    if (fileSearch.query !== searchQuery) fileSearch.setQuery(searchQuery)
  }, [searchQuery])

  const deleteMutation = useMutation({
    mutationFn: deleteRemoteFile,
    onError: (error: unknown) =>
      toast.error(getErrorMessage(error, t('files.toast.deleteFailed'))),
    onSuccess: async () => {
      toast.success(t('files.toast.fileDeleted'))
      closeDetail()
      await queryClient.invalidateQueries({ queryKey: filesQueryKey })
    },
  })

  const confirmAndDelete = useCallback(
    async (item: FileRowItem<RemoteFile>) => {
      const ok = await confirmDialog({
        description: item.raw.inUse
          ? t('files.remote.confirmDeleteInUse')
          : undefined,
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
      buildFileRowActions<RemoteFile>({
        onDelete: (item) => void confirmAndDelete(item),
        onOpen: (item) => openItem(item),
        t,
      }),
    [t, openItem, confirmAndDelete],
  )

  const { selection } = useListKeyboard<FileRowItem<RemoteFile>>({
    actions,
    getId: (item) => item.id,
    items: filtered,
    onItemFocus: (id) => {
      const item = filtered.find((entry) => entry.id === id)
      if (item) openItem(item, { replace: true })
    },
    resetOn: [page, searchQuery],
    scopeId: FOCUS_SCOPE_ID,
  })

  const isEmpty = !remoteQuery.isLoading && total === 0 && adapted.length === 0

  const ctxValue = useMemo(
    () => ({
      deleteDisabled: deleteMutation.isPending,
      onBack: closeDetail,
      onDelete: (item: FileRowItem<RemoteFile>) => void confirmAndDelete(item),
      onOpenPreview: (next: { name: string; url: string }) => setPreview(next),
    }),
    [deleteMutation.isPending, closeDetail, confirmAndDelete],
  )

  const header = (
    <>
      <PageHeader
        actions={[
          {
            disabled: remoteQuery.isFetching,
            icon: RefreshCw,
            iconOnly: true,
            kind: 'button',
            label: t('files.action.refresh'),
            onClick: () => void remoteQuery.refetch(),
          },
        ]}
        count={total}
      />
      {isEmpty ? null : (
        <PageTabRow>
          <FileSearchField onChange={setSearchQuery} value={searchQuery} />
        </PageTabRow>
      )}
    </>
  )

  return (
    <RemoteFilesRouteContext.Provider value={ctxValue}>
      <MasterDetailShell
        detailScopeId={`${FOCUS_SCOPE_ID}-detail`}
        empty={
          isEmpty ? (
            <FilePageEmpty
              action={
                <Button
                  onClick={() => navigate('/files')}
                  type="button"
                  variant="secondary"
                >
                  {t('files.remote.viewLocalFiles')}
                </Button>
              }
              icon={Cloud}
              label={t('files.empty.remoteFiles')}
            />
          ) : undefined
        }
        emptyDetail={
          <FileOverview
            description={t('files.remote.description')}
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
              {remoteQuery.isLoading && adapted.length === 0 ? (
                <FileListSkeleton />
              ) : filtered.length === 0 ? (
                <FileListEmpty label={t('files.search.noMatches')} />
              ) : (
                filtered.map((item) => (
                  <FileListRow<RemoteFile>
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
    </RemoteFilesRouteContext.Provider>
  )
}
