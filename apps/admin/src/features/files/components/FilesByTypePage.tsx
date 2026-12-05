import { useMutation, useQueryClient } from '@tanstack/react-query'
import { RefreshCw, Upload } from 'lucide-react'
import type { ChangeEvent, ReactNode } from 'react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate, useParams } from 'react-router'
import { toast } from 'sonner'

import type { FileItem, FileType } from '~/api/files'
import { deleteFileByTypeAndName } from '~/api/files'
import { DESKTOP_MEDIA_QUERY, useMediaQuery } from '~/hooks/use-media-query'
import { useI18n } from '~/i18n'
import { confirmDialog } from '~/ui/feedback/confirm'
import { FocusScope } from '~/ui/focus-scope'
import { MasterDetailShell } from '~/ui/layout/master-detail-shell'
import { PageHeader } from '~/ui/layout/page-layout'
import { PageTabRow } from '~/ui/layout/page-tab-row'
import { useListKeyboard } from '~/ui/list-actions'
import { TabList } from '~/ui/patterns/TabList'
import { Button } from '~/ui/primitives/button'
import { Scroll } from '~/ui/primitives/scroll'

import { filesQueryKey, fileTypeOptions } from '../constants'
import { useFileListNavigation } from '../hooks/useFileListNavigation'
import { useFilesByTypeList } from '../hooks/useFilesByTypeList'
import { useFileSearch } from '../hooks/useFileSearch'
import { useFileUploader } from '../hooks/useFileUploader'
import { useSearchTermParam } from '../hooks/useSearchTermParam'
import type { FileRowItem } from '../utils/adapters'
import { adaptFileItem } from '../utils/adapters'
import { buildFileRowActions } from '../utils/file-row-actions'
import { getErrorMessage } from '../utils/format'
import { FileListEmpty, FilePageEmpty } from './FileListEmpty'
import { FileListRow } from './FileListRow'
import { FileListSkeleton } from './FileListSkeleton'
import { FileOverview } from './FileOverview'
import { FilePreviewLightbox } from './FilePreviewLightbox'
import { FileSearchField } from './FileSearchField'
import { FilesByTypeRouteContext } from './files-by-type-route-context'
import { UploadDropZoneShell } from './UploadDropOverlay'
import { UploadProgressDock } from './UploadProgressDock'

const FOCUS_SCOPE_ID = 'files-list'

export function FilesByTypePage() {
  const { t } = useI18n()
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  const params = useParams<{ id?: string }>()
  const detailName = params.id ?? null
  const { allFiles, fileType, filesQuery, setFileType } = useFilesByTypeList()
  const [searchQuery, setSearchQuery] = useSearchTermParam()
  const { closeDetail, openItem } = useFileListNavigation('/files')
  const [preview, setPreview] = useState<null | { name: string; url: string }>(
    null,
  )
  const [naturalSize, setNaturalSize] = useState<null | {
    width: number
    height: number
  }>(null)

  const uploadInputRef = useRef<HTMLInputElement>(null)
  const isDesktop = useMediaQuery(DESKTOP_MEDIA_QUERY)

  const currentTypeOption = fileTypeOptions.find(
    (option) => option.value === fileType,
  )!

  const adapted = useMemo(
    () => allFiles.map((item) => adaptFileItem(item)),
    [allFiles],
  )
  const fileSearch = useFileSearch(adapted)
  const filtered = fileSearch.items

  useEffect(() => {
    if (fileSearch.query !== searchQuery) fileSearch.setQuery(searchQuery)
  }, [searchQuery])

  useEffect(() => {
    setNaturalSize(null)
  }, [detailName])

  const deleteMutation = useMutation({
    mutationFn: (item: FileItem) =>
      deleteFileByTypeAndName(fileType, item.name),
    onError: (error: unknown) =>
      toast.error(getErrorMessage(error, t('files.toast.deleteFailed'))),
    onSuccess: async () => {
      toast.success(t('files.toast.fileDeleted'))
      closeDetail()
      await queryClient.invalidateQueries({ queryKey: filesQueryKey })
    },
  })

  const uploader = useFileUploader({
    acceptImage: currentTypeOption.acceptImage,
    notImageMessage: (name) => t('files.toast.notImageFile', { name }),
    onSettled: async ({ successCount }) => {
      if (successCount > 0) {
        toast.success(t('files.toast.uploaded', { count: successCount }))
        await queryClient.invalidateQueries({ queryKey: filesQueryKey })
      }
    },
    onValidationError: (message) => toast.error(message),
    type: fileType,
    uploadFailedMessage: t('files.toast.uploadFailed'),
  })

  const confirmAndDelete = useCallback(
    async (item: FileRowItem<FileItem>) => {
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
      buildFileRowActions<FileItem>({
        onDelete: (item) => void confirmAndDelete(item),
        onOpen: (item) => openItem(item),
        t,
      }),
    [t, openItem, confirmAndDelete],
  )

  const { selection } = useListKeyboard<FileRowItem<FileItem>>({
    actions,
    getId: (item) => item.id,
    items: filtered,
    onItemFocus: (id) => {
      const item = filtered.find((entry) => entry.id === id)
      if (item) openItem(item, { replace: true })
    },
    resetOn: [fileType, searchQuery],
    scopeId: FOCUS_SCOPE_ID,
  })

  const onUploadChange = (event: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files ?? [])
    event.target.value = ''
    void uploader.upload(files)
  }

  const openUploadPicker = () => uploadInputRef.current?.click()

  const selectType = (next: FileType) => {
    setFileType(next)
    const sp = new URLSearchParams()
    sp.set('type', next)
    if (searchQuery) sp.set('q', searchQuery)
    navigate(`/files?${sp.toString()}`, { replace: true })
  }

  const typeLabel = t(currentTypeOption.labelKey)
  const isEmpty = !filesQuery.isLoading && adapted.length === 0

  const ctxValue = useMemo(
    () => ({
      fileType,
      typeLabel,
      deleteDisabled: deleteMutation.isPending,
      onBack: closeDetail,
      onDelete: (item: FileRowItem<FileItem>) => void confirmAndDelete(item),
      onOpenPreview: (next: { name: string; url: string }) => setPreview(next),
      onDimensions: setNaturalSize,
      naturalSize,
    }),
    [
      fileType,
      typeLabel,
      deleteMutation.isPending,
      closeDetail,
      confirmAndDelete,
      naturalSize,
    ],
  )

  const withDropZone = (children: ReactNode) => (
    <UploadDropZoneShell
      enabled={isDesktop}
      hint={
        currentTypeOption.acceptImage
          ? t('files.upload.overlay.hint.image')
          : t('files.upload.overlay.hint.any')
      }
      label={t('files.upload.overlay.label')}
      onFiles={(files) => void uploader.upload(files)}
    >
      {children}
    </UploadDropZoneShell>
  )

  const header = (
    <>
      <PageHeader
        actions={[
          {
            disabled: filesQuery.isFetching,
            icon: RefreshCw,
            iconOnly: true,
            kind: 'button',
            label: t('files.action.refresh'),
            onClick: () => void filesQuery.refetch(),
          },
          {
            disabled: uploader.busy,
            icon: Upload,
            kind: 'button',
            label: t('files.action.uploadFiles'),
            onClick: openUploadPicker,
            primary: true,
          },
        ]}
        count={adapted.length}
      />
      <PageTabRow
        trailing={
          isEmpty ? null : (
            <FileSearchField onChange={setSearchQuery} value={searchQuery} />
          )
        }
      >
        <TabList
          activeKey={fileType}
          ariaLabel={t('files.source.files')}
          items={fileTypeOptions.map((option) => ({
            key: option.value,
            label: t(option.labelKey),
          }))}
          onSelect={selectType}
        />
      </PageTabRow>
    </>
  )

  return (
    <FilesByTypeRouteContext.Provider value={ctxValue}>
      <input
        accept={currentTypeOption.acceptImage ? 'image/*' : undefined}
        className="hidden"
        multiple
        onChange={onUploadChange}
        ref={uploadInputRef}
        type="file"
      />
      <MasterDetailShell
        detailScopeId={`${FOCUS_SCOPE_ID}-detail`}
        empty={
          isEmpty
            ? withDropZone(
                <>
                  <FilePageEmpty
                    action={
                      <Button
                        disabled={uploader.busy}
                        onClick={openUploadPicker}
                        type="button"
                        variant="secondary"
                      >
                        <Upload aria-hidden="true" className="size-4" />
                        {t('files.action.uploadFiles')}
                      </Button>
                    }
                    label={t('files.empty.filesOfType', { type: typeLabel })}
                  />
                  <UploadProgressDock items={uploader.items} />
                </>,
              )
            : undefined
        }
        emptyDetail={
          <FileOverview
            items={adapted}
            onOpen={(item) => openItem(item)}
            total={adapted.length}
          />
        }
        header={header}
        list={withDropZone(
          <FocusScope
            className="outline-hidden flex h-full min-h-0 flex-col"
            id={FOCUS_SCOPE_ID}
          >
            <Scroll className="flex-1">
              {filesQuery.isLoading && adapted.length === 0 ? (
                <FileListSkeleton />
              ) : filtered.length === 0 ? (
                <FileListEmpty label={t('files.search.noMatches')} />
              ) : (
                filtered.map((item) => (
                  <FileListRow<FileItem>
                    actions={actions}
                    cursor={selection.isCursor(item.id)}
                    isDetailTarget={detailName === item.id}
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

            <UploadProgressDock items={uploader.items} />
          </FocusScope>,
        )}
      />
      <FilePreviewLightbox image={preview} onClose={() => setPreview(null)} />
    </FilesByTypeRouteContext.Provider>
  )
}
