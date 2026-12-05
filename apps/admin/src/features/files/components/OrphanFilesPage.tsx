import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Loader2, RefreshCw, ScanSearch } from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useParams } from 'react-router'
import { toast } from 'sonner'

import type { OrphanFile } from '~/api/files'
import { batchDeleteOrphanFiles } from '~/api/files'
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
import { useOrphanFilesList } from '../hooks/useOrphanFilesList'
import { useOrphanMaintenance } from '../hooks/useOrphanMaintenance'
import { useSearchTermParam } from '../hooks/useSearchTermParam'
import type { FileRowItem } from '../utils/adapters'
import { adaptOrphanFile } from '../utils/adapters'
import { buildFileRowActions } from '../utils/file-row-actions'
import { getErrorMessage } from '../utils/format'
import { FileListEmpty, FilePageEmpty } from './FileListEmpty'
import { FileListRow } from './FileListRow'
import { FileListSkeleton } from './FileListSkeleton'
import { FileOverview } from './FileOverview'
import { FilePreviewLightbox } from './FilePreviewLightbox'
import { FileSearchField } from './FileSearchField'
import { OrphanFilesRouteContext } from './orphan-files-route-context'
import { OrphanMaintenanceMenu } from './OrphanMaintenanceMenu'
import { OrphanSelectionBar } from './OrphanSelectionBar'

const FOCUS_SCOPE_ID = 'orphan-files-list'

export function OrphanFilesPage() {
  const { t } = useI18n()
  const queryClient = useQueryClient()
  const params = useParams<{ id?: string }>()
  const detailId = params.id ?? null
  const { orphans, orphansQuery, page, pageCount, setPage, total } =
    useOrphanFilesList()
  const [searchQuery, setSearchQuery] = useSearchTermParam()
  const { closeDetail, openItem } = useFileListNavigation('/files/orphans')
  const [preview, setPreview] = useState<null | { name: string; url: string }>(
    null,
  )
  const [selectAllAcross, setSelectAllAcross] = useState(false)
  const selectionClearRef = useRef<(() => void) | null>(null)

  const adapted = useMemo(
    () => orphans.map((item) => adaptOrphanFile(item, t)),
    [orphans, t],
  )
  const fileSearch = useFileSearch(adapted)
  const filtered = fileSearch.items

  useEffect(() => {
    if (fileSearch.query !== searchQuery) fileSearch.setQuery(searchQuery)
  }, [searchQuery])

  const deleteMutation = useMutation({
    mutationFn: (item: OrphanFile) =>
      batchDeleteOrphanFiles({ ids: [item.id] }),
    onError: (error: unknown) =>
      toast.error(getErrorMessage(error, t('files.toast.deleteFailed'))),
    onSuccess: async () => {
      toast.success(t('files.toast.orphanDeleted'))
      closeDetail()
      await queryClient.invalidateQueries({ queryKey: filesQueryKey })
    },
  })

  const batchDeleteMutation = useMutation({
    mutationFn: (input: { all: true } | { ids: string[] }) =>
      batchDeleteOrphanFiles(input),
    onError: (error: unknown) =>
      toast.error(getErrorMessage(error, t('files.toast.batchDeleteFailed'))),
    onSuccess: async (result) => {
      toast.success(
        t('files.toast.orphansDeleted', { count: result.deletedCount }),
      )
      selectionClearRef.current?.()
      setSelectAllAcross(false)
      await queryClient.invalidateQueries({ queryKey: filesQueryKey })
    },
  })

  const confirmAndDelete = useCallback(
    async (item: FileRowItem<OrphanFile>) => {
      const ok = await confirmDialog({
        destructive: true,
        title: t('files.confirmDeleteNamed', { name: item.name }),
      })
      if (!ok) return
      deleteMutation.mutate(item.raw)
    },
    [deleteMutation, t],
  )

  const actions = useMemo(
    () =>
      buildFileRowActions<OrphanFile>({
        onDelete: (item) => void confirmAndDelete(item),
        onOpen: (item) => openItem(item),
        t,
      }),
    [t, openItem, confirmAndDelete],
  )

  const { selection } = useListKeyboard<FileRowItem<OrphanFile>>({
    actions,
    getId: (item) => item.id,
    items: filtered,
    onBeforeSelectionReset: () => setSelectAllAcross(false),
    onItemFocus: (id) => {
      const item = filtered.find((entry) => entry.id === id)
      if (item) openItem(item, { replace: true })
    },
    resetOn: [page, searchQuery],
    scopeId: FOCUS_SCOPE_ID,
  })
  selectionClearRef.current = selection.clear

  const selectedCount = selection.size
  const visibleIds = filtered.map((item) => item.id)
  const allVisibleSelected =
    visibleIds.length > 0 && visibleIds.every((id) => selection.isSelected(id))
  const indeterminate = selectedCount > 0 && !allVisibleSelected

  const confirmBatchDelete = async () => {
    const scope = selectAllAcross
      ? t('files.orphans.scope.all', { count: total })
      : t('files.orphans.scope.selected', { count: selectedCount })
    const ok = await confirmDialog({
      destructive: true,
      title: t('files.orphans.confirmBatchDelete', { scope }),
    })
    if (!ok) return
    batchDeleteMutation.mutate(
      selectAllAcross
        ? { all: true }
        : { ids: selection.getSelectedTargets().map((item) => item.id) },
    )
  }

  const maintenance = useOrphanMaintenance({ setPage })
  const reconcileFlowActive = maintenance.reconcileFlowActive
  const reconcileReferences = maintenance.reconcileReferences
  const confirmCleanup = maintenance.confirmCleanup
  const refreshing = orphansQuery.isFetching
  const maintenanceRunning = reconcileFlowActive || maintenance.cleanupPending
  const maintenanceBusy = maintenanceRunning || refreshing
  const isEmpty = !orphansQuery.isLoading && total === 0 && adapted.length === 0

  const ctxValue = useMemo(
    () => ({
      page,
      listUpdatedAt: orphansQuery.dataUpdatedAt,
      deleteDisabled: deleteMutation.isPending,
      onBack: closeDetail,
      onDelete: (item: FileRowItem<OrphanFile>) => void confirmAndDelete(item),
      onOpenPreview: (next: { name: string; url: string }) => setPreview(next),
    }),
    [
      page,
      orphansQuery.dataUpdatedAt,
      deleteMutation.isPending,
      closeDetail,
      confirmAndDelete,
    ],
  )

  const reconcileButton = (
    <Button
      disabled={maintenanceBusy}
      onClick={() => void reconcileReferences()}
      type="button"
      variant="secondary"
    >
      {reconcileFlowActive ? (
        <Loader2 aria-hidden="true" className="size-4 animate-spin" />
      ) : (
        <ScanSearch aria-hidden="true" className="size-4" />
      )}
      {t('files.orphans.reconcile')}
    </Button>
  )

  const header = (
    <>
      <PageHeader
        actions={[
          {
            disabled: maintenanceBusy,
            icon: RefreshCw,
            iconOnly: true,
            kind: 'button',
            label: t('files.action.refresh'),
            onClick: () => void orphansQuery.refetch(),
          },
          {
            kind: 'custom',
            node: (
              <OrphanMaintenanceMenu
                busy={maintenanceBusy}
                cleanupPending={maintenance.cleanupPending}
                onCleanup={() => void confirmCleanup()}
                onReconcile={() => void reconcileReferences()}
                reconcilePending={reconcileFlowActive}
              />
            ),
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
    <OrphanFilesRouteContext.Provider value={ctxValue}>
      <MasterDetailShell
        detailScopeId={`${FOCUS_SCOPE_ID}-detail`}
        empty={
          isEmpty ? (
            <FilePageEmpty
              action={reconcileButton}
              label={t('files.empty.orphans')}
            />
          ) : undefined
        }
        emptyDetail={
          <FileOverview
            description={t('files.orphans.cleanupNote')}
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
            {filtered.length > 0 ? (
              <OrphanSelectionBar
                allVisibleSelected={allVisibleSelected}
                deletePending={batchDeleteMutation.isPending}
                indeterminate={indeterminate}
                onClearAll={() => {
                  setSelectAllAcross(false)
                  selection.clear()
                }}
                onDelete={() => void confirmBatchDelete()}
                onSelectAcross={() => setSelectAllAcross(true)}
                onTogglePage={(checked) => {
                  setSelectAllAcross(false)
                  if (checked) selection.selectAll()
                  else selection.clear()
                }}
                pageCount={pageCount}
                selectAllAcross={selectAllAcross}
                selectedCount={selectedCount}
                total={total}
              />
            ) : null}

            <Scroll className="flex-1">
              {orphansQuery.isLoading && adapted.length === 0 ? (
                <FileListSkeleton />
              ) : filtered.length === 0 ? (
                <FileListEmpty label={t('files.search.noMatches')} />
              ) : (
                filtered.map((item) => (
                  <FileListRow<OrphanFile>
                    actions={actions}
                    checked={selectAllAcross || selection.isSelected(item.id)}
                    cursor={selection.isCursor(item.id)}
                    isDetailTarget={detailId === item.id}
                    item={item}
                    key={item.id}
                    onCheck={(_id, checked) => {
                      setSelectAllAcross(false)
                      if (checked) selection.toggleWithAnchor(item.id)
                      else selection.toggle(item.id)
                    }}
                    onSelect={(mode) => {
                      if (mode === 'range') selection.selectRange(item.id)
                      else if (mode === 'toggle')
                        selection.toggleWithAnchor(item.id)
                      else {
                        selection.setCursor(item.id)
                        openItem(item)
                      }
                    }}
                    selectable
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
    </OrphanFilesRouteContext.Provider>
  )
}
