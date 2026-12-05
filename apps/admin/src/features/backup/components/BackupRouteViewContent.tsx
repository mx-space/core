import { useQuery, useQueryClient } from '@tanstack/react-query'
import {
  Download,
  History,
  Plus,
  RefreshCw,
  Trash2,
  Upload,
} from 'lucide-react'
import { useCallback, useMemo, useRef, useState } from 'react'
import { useNavigate, useParams } from 'react-router'

import type { BackupFile } from '~/api/backups'
import { getBackups } from '~/api/backups'
import { useI18n } from '~/i18n'
import { adminQueryKeys } from '~/query/keys'
import { MasterDetailShell } from '~/ui/layout/master-detail-shell'
import { PageHeader } from '~/ui/layout/page-layout'
import type { ListAction } from '~/ui/list-actions'
import { Button } from '~/ui/primitives/button'
import { Checkbox } from '~/ui/primitives/checkbox'
import { Scroll } from '~/ui/primitives/scroll'

import { useBackupOperations } from '../hooks/use-backup-operations'
import { BackupRouteContext } from './backup-route-context'
import { BackupListEmptyState } from './BackupListEmptyState'
import { BackupListItem } from './BackupListItem'
import { BackupListSkeleton } from './BackupListSkeleton'
import { BackupOverview } from './BackupOverview'

const BASE_PATH = '/maintenance/backup'

export function BackupRouteViewContent() {
  const { t } = useI18n()
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  const params = useParams<{ filename?: string }>()
  const detailFilename = params.filename ?? null
  const fileInputRef = useRef<HTMLInputElement>(null)
  const [selectedKeys, setSelectedKeys] = useState<Set<string>>(new Set())

  const backupsQuery = useQuery({
    queryFn: getBackups,
    queryKey: adminQueryKeys.backups.list(),
  })

  const backups = useMemo(
    () =>
      [...(backupsQuery.data ?? [])].sort((a, b) =>
        b.filename.localeCompare(a.filename),
      ),
    [backupsQuery.data],
  )
  const allSelected = backups.length > 0 && selectedKeys.size === backups.length

  const openBackup = useCallback(
    (filename: string) => {
      navigate(`${BASE_PATH}/${encodeURIComponent(filename)}`)
    },
    [navigate],
  )

  const closeDetail = useCallback(() => {
    navigate(BASE_PATH)
  }, [navigate])

  const operations = useBackupOperations({
    onCreated: openBackup,
    onRemoved: (filenames) => {
      setSelectedKeys((current) => {
        const next = new Set(current)
        filenames.forEach((filename) => next.delete(filename))
        return next
      })
      if (detailFilename && filenames.includes(detailFilename)) closeDetail()
    },
  })
  const { download, remove, rollback, rollingBack } = operations

  const actions = useMemo<ListAction<BackupFile>[]>(
    () => [
      {
        icon: Download,
        key: 'download',
        label: t('backup.detail.download'),
        run: ([item]) => download(item),
      },
      {
        icon: History,
        key: 'rollback',
        label: t(
          rollingBack ? 'backup.detail.rollingBack' : 'backup.detail.rollback',
        ),
        run: ([item]) => rollback(item),
      },
      {
        danger: true,
        icon: Trash2,
        key: 'delete',
        label: t('common.delete'),
        run: ([item]) => remove(item),
      },
    ],
    [download, remove, rollback, rollingBack, t],
  )

  const toggleSelect = (filename: string, checked: boolean) => {
    setSelectedKeys((current) => {
      const next = new Set(current)
      if (checked) next.add(filename)
      else next.delete(filename)
      return next
    })
  }

  const toggleSelectAll = () => {
    setSelectedKeys(() =>
      allSelected ? new Set() : new Set(backups.map((item) => item.filename)),
    )
  }

  const pickRestoreFile = () => fileInputRef.current?.click()

  const ctxValue = useMemo(
    () => ({ actions, onBack: closeDetail }),
    [actions, closeDetail],
  )

  const header = (
    <>
      <PageHeader
        actions={[
          {
            disabled: backupsQuery.isFetching,
            icon: RefreshCw,
            iconOnly: true,
            kind: 'button',
            label: t('common.refresh'),
            onClick: () =>
              void queryClient.invalidateQueries({
                queryKey: adminQueryKeys.backups.root,
              }),
          },
          {
            disabled: operations.restoring,
            icon: Upload,
            iconOnly: true,
            kind: 'button',
            label: t('backup.actions.uploadRestore'),
            onClick: pickRestoreFile,
          },
          {
            disabled: operations.creating,
            icon: Plus,
            kind: 'button',
            label: t('backup.actions.create'),
            onClick: operations.create,
            primary: true,
          },
        ]}
        count={backups.length}
      />
      <input
        accept=".mxbackup,.zip"
        className="hidden"
        onChange={(event) => {
          const file = event.target.files?.[0]
          event.target.value = ''
          if (file) void operations.restoreFromFile(file)
        }}
        ref={fileInputRef}
        type="file"
      />
    </>
  )

  const isEmpty = !backupsQuery.isLoading && backups.length === 0

  return (
    <BackupRouteContext.Provider value={ctxValue}>
      <MasterDetailShell
        empty={
          isEmpty ? <BackupListEmptyState onRestore={pickRestoreFile} /> : null
        }
        emptyDetail={<BackupOverview backups={backups} onOpen={openBackup} />}
        header={header}
        onDismiss={closeDetail}
        list={
          <section className="flex h-full min-h-0 flex-col">
            <div className="flex h-9 shrink-0 items-center justify-between gap-3 border-b border-border px-4">
              <div className="flex min-w-0 items-center gap-3">
                <Checkbox
                  aria-label={t('backup.list.selectAllAria')}
                  checked={allSelected}
                  indeterminate={selectedKeys.size > 0 && !allSelected}
                  onCheckedChange={toggleSelectAll}
                />
                <span className="truncate text-xs text-fg-subtle">
                  {selectedKeys.size > 0
                    ? t('backup.list.selected', { count: selectedKeys.size })
                    : t('backup.list.selectAll')}
                </span>
              </div>
              {selectedKeys.size > 0 ? (
                <Button
                  className="h-7 px-2 text-xs text-danger hover:text-danger"
                  disabled={operations.removingMany}
                  onClick={() =>
                    void operations.removeMany(Array.from(selectedKeys))
                  }
                  type="button"
                  variant="ghost"
                >
                  <Trash2 aria-hidden="true" className="size-3.5" />
                  {t('backup.actions.batchDelete')}
                </Button>
              ) : null}
            </div>

            <Scroll className="flex-1">
              {backupsQuery.isLoading && backups.length === 0 ? (
                <BackupListSkeleton />
              ) : (
                backups.map((item) => (
                  <BackupListItem
                    actions={actions}
                    checked={selectedKeys.has(item.filename)}
                    item={item}
                    key={item.filename}
                    onSelect={() => openBackup(item.filename)}
                    onToggleCheck={toggleSelect}
                    selected={detailFilename === item.filename}
                  />
                ))
              )}
            </Scroll>
          </section>
        }
      />
    </BackupRouteContext.Provider>
  )
}
