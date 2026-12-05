import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate, useParams } from 'react-router'

import { getSnippets } from '~/api/snippets'
import { useI18n } from '~/i18n'
import type { SnippetModel } from '~/models/snippet'
import { adminQueryKeys } from '~/query/keys'
import { FocusScope } from '~/ui/focus-scope'
import { MasterDetailShell } from '~/ui/layout/master-detail-shell'
import { Scroll } from '~/ui/primitives/scroll'

import { emptySnippet, snippetsQueryKey } from '../constants'
import type { SnippetMovePickerState } from '../hooks/use-snippet-row-actions'
import { useSnippetRowActions } from '../hooks/use-snippet-row-actions'
import { useSnippetRename } from '../hooks/use-snippet-rename'
import { useSnippetDeletion } from '../hooks/use-snippet-deletion'
import { useSnippetDrafts } from '../hooks/use-snippet-drafts'
import { useSnippetMove } from '../hooks/use-snippet-move'
import { useSnippetVfs } from '../hooks/use-snippet-vfs'
import { useSnippetsListSearch } from '../hooks/use-snippets-list-search'
import {
  buildTreeFlatVisible,
  useTreeKeyboard,
} from '../hooks/use-tree-keyboard'
import { useTreeSelection } from '../hooks/use-tree-selection'
import {
  collectAncestorPrefixes,
  getParentPrefix,
  hydrateExpandedPrefixes,
  nextUntitledFilePath,
  persistExpandedPrefixes,
  toSnippetModel,
} from '../utils/snippet-tree-paths'
import { SnippetFolderDraftForm } from './SnippetFolderDraftForm'
import {
  buildSnippetTree,
  filterTreeBySearch,
  flattenVisibleSnippets,
  SnippetList,
} from './SnippetList'
import { SnippetMovePicker } from './SnippetMovePicker'
import { SnippetsDialogs } from './SnippetsDialogs'
import { SnippetsOverview } from './SnippetsOverview'
import { SnippetsPageHeader } from './SnippetsPageHeader'
import { SnippetsRouteContext } from './snippets-route-context'
import { SnippetSkeleton, SnippetsPageEmpty } from './SnippetStates'
import { SnippetsTabRow } from './SnippetsTabRow'

const FOCUS_SCOPE_ID = 'snippets-list'

export function SnippetsRouteViewContent() {
  const { t } = useI18n()
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  const params = useParams<{ id?: string }>()
  const selectedId = params.id ?? null
  const { search, setSearch, withListSearch } = useSnippetsListSearch()
  const [importOpen, setImportOpen] = useState(false)
  const [installOpen, setInstallOpen] = useState(false)
  const [installInitialPackages, setInstallInitialPackages] = useState('')
  const [dependenciesOpen, setDependenciesOpen] = useState(false)
  const [compiledTarget, setCompiledTarget] = useState<SnippetModel | null>(
    null,
  )
  const [logsTarget, setLogsTarget] = useState<SnippetModel | null>(null)
  const [expandedPrefixes, setExpandedPrefixes] = useState<
    Record<string, boolean>
  >(() => hydrateExpandedPrefixes())
  const [selectedPrefix, setSelectedPrefix] = useState('')
  const [stagedPrefixes, setStagedPrefixes] = useState<string[]>([])
  const [focusedPath, setFocusedPath] = useState<string | null>(null)
  const [movePicker, setMovePicker] = useState<SnippetMovePickerState | null>(
    null,
  )
  const searchInputRef = useRef<HTMLInputElement>(null)

  const {
    cancelRename,
    commitRename,
    pendingRenamePath,
    renamingPath,
    startRename,
  } = useSnippetRename({ queryClient, t })

  const listQuery = useQuery({
    placeholderData: (previous) => previous,
    queryFn: () => getSnippets({ limit: 1000, recursive: true }),
    queryKey: adminQueryKeys.snippets.vfs('', true),
  })

  const snippets = useMemo(
    () => (listQuery.data?.objects ?? []).map(toSnippetModel),
    [listQuery.data?.objects],
  )

  const treeNodes = useMemo(
    () => buildSnippetTree(snippets, stagedPrefixes),
    [snippets, stagedPrefixes],
  )

  const displayTreeNodes = useMemo(
    () => filterTreeBySearch(treeNodes, search),
    [search, treeNodes],
  )

  const { flatItems, treeFlatVisible } = useMemo(
    () => ({
      flatItems: flattenVisibleSnippets(displayTreeNodes, expandedPrefixes),
      treeFlatVisible: buildTreeFlatVisible(displayTreeNodes, expandedPrefixes),
    }),
    [displayTreeNodes, expandedPrefixes],
  )

  // Lazy-initialize focusedPath once the tree is hydrated: prefer the file
  // matching :id, then the current folder selection, then the first visible
  // node. Subsequent navigation updates focusedPath directly.
  useEffect(() => {
    if (focusedPath !== null) return
    if (selectedId && selectedId !== 'new') {
      const match = snippets.find((s) => s.id === selectedId)
      if (match) {
        setFocusedPath(match.path)
        return
      }
    }
    if (selectedPrefix) {
      setFocusedPath(selectedPrefix)
      return
    }
    const firstVisible = flatItems[0]
    if (firstVisible) setFocusedPath(firstVisible.path)
  }, [flatItems, focusedPath, selectedId, selectedPrefix, snippets])

  const focusTreePath = useCallback((path: string | null) => {
    if (!path) return
    document
      .querySelector<HTMLElement>(`[data-tree-path=${CSS.escape(path)}]`)
      ?.focus()
  }, [])

  useEffect(() => {
    focusTreePath(focusedPath)
  }, [focusTreePath, focusedPath])

  useEffect(() => {
    persistExpandedPrefixes(expandedPrefixes)
  }, [expandedPrefixes])

  const revealOnMountRef = useRef(false)
  useEffect(() => {
    if (revealOnMountRef.current) return
    if (!selectedId || selectedId === 'new') return
    const match = snippets.find((s) => s.id === selectedId)
    if (!match) return
    revealOnMountRef.current = true
    const ancestors = collectAncestorPrefixes(match.path)
    if (ancestors.length === 0) return
    setExpandedPrefixes((current) => {
      const next = { ...current }
      for (const prefix of ancestors) next[prefix] = true
      return next
    })
  }, [selectedId, snippets])

  const invalidateSnippets = useCallback(async () => {
    await queryClient.invalidateQueries({ queryKey: snippetsQueryKey })
  }, [queryClient])

  const closeDetail = useCallback(() => {
    navigate(withListSearch('/snippets'))
  }, [navigate, withListSearch])

  const selectSnippet = useCallback(
    (snippet: SnippetModel) => {
      setSelectedPrefix(getParentPrefix(snippet.path))
      setFocusedPath(snippet.path)
      navigate(withListSearch(`/snippets/${snippet.id}`))
    },
    [navigate, withListSearch],
  )

  const vfs = useSnippetVfs()
  const selection = useTreeSelection({
    onSelectFile: selectSnippet,
    visibleFiles: flatItems,
  })
  const { checked, clearChecked } = selection

  const deletion = useSnippetDeletion({
    checked,
    clearChecked,
    closeDetail,
    invalidateSnippets,
    snippets,
    vfs,
  })
  const {
    deleteFolder,
    deletingFileId,
    deletingFolderPath,
    handleTreeDelete,
    requestDelete,
    runBatchDelete,
  } = deletion

  const drafts = useSnippetDrafts({
    invalidateSnippets,
    onCreated: (created) => navigate(withListSearch(`/snippets/${created.id}`)),
    setExpandedPrefixes,
    setSelectedPrefix,
    setStagedPrefixes,
    snippets,
  })
  const {
    cancelCreateFolder,
    commitCreateFolder,
    fileDraft,
    folderDraftName,
    folderDraftParent,
    handleDraftCancel,
    handleDraftChange,
    handleDraftCommit,
    setFolderDraftName,
    startCreateFolder,
    startInlineCreate,
  } = drafts

  const toggleFolder = useCallback((prefix: string) => {
    setExpandedPrefixes((state) => ({
      ...state,
      [prefix]: !(state[prefix] === true),
    }))
  }, [])

  const selectFolder = useCallback(
    (prefix: string) => {
      setSelectedPrefix(prefix)
      setFocusedPath(prefix)
      clearChecked()
    },
    [clearChecked],
  )

  const rowActions = useSnippetRowActions({
    checked,
    clearChecked,
    deleteFolder,
    requestDelete,
    runBatchDelete,
    selectSnippet,
    setExpandedPrefixes,
    setFocusedPath,
    setMovePicker,
    setSelectedPrefix,
    startCreateFolder,
    startInlineCreate,
    startRename,
  })

  useTreeKeyboard({
    disabled:
      renamingPath !== null || movePicker !== null || fileDraft !== null,
    expandedPrefixes,
    flatVisible: treeFlatVisible,
    focusedPath,
    onDelete: handleTreeDelete,
    onEscape: () => {
      if (checked.size === 0) return false
      clearChecked()
      return true
    },
    onRename: (path) => startRename(path),
    onSelectFile: selectSnippet,
    onToggleExpand: toggleFolder,
    scopeId: FOCUS_SCOPE_ID,
    searchInputRef,
    setFocusedPath,
  })

  const pendingPaths = useMemo(() => {
    const out = new Set<string>()
    if (pendingRenamePath) {
      out.add(pendingRenamePath)
      if (pendingRenamePath.endsWith('/')) {
        // optimistic patch already moved descendant paths; still mark prefix busy
        for (const snippet of snippets) {
          if (snippet.path.startsWith(pendingRenamePath)) out.add(snippet.path)
        }
      }
    }
    const deletingFile = snippets.find((entry) => entry.id === deletingFileId)
    if (deletingFile) out.add(deletingFile.path)
    if (deletingFolderPath) out.add(deletingFolderPath)
    return out
  }, [deletingFileId, deletingFolderPath, pendingRenamePath, snippets])

  const handleSaved = useCallback(
    (snippet: SnippetModel) => {
      navigate(withListSearch(`/snippets/${snippet.id}`))
      setStagedPrefixes((current) =>
        current.filter((prefix) => !snippet.path.startsWith(prefix)),
      )
      void invalidateSnippets()
    },
    [invalidateSnippets, navigate, withListSearch],
  )

  const { handleMoveCommit, handleRootDragOver, handleRootDrop, treeDrag } =
    useSnippetMove({ checked, clearChecked, movePicker, vfs })

  const handleInstallDependency = useCallback(() => {
    setInstallInitialPackages('')
    setInstallOpen(true)
  }, [])

  const routeContextValue = useMemo(
    () => ({
      deleting: deletion.isDeleting,
      emptySnippet: {
        ...emptySnippet,
        path: nextUntitledFilePath(selectedPrefix, snippets),
      },
      onBack: closeDetail,
      onDelete: requestDelete,
      onInstallDependency: handleInstallDependency,
      onOpenCompiled: (snippet: SnippetModel) => setCompiledTarget(snippet),
      onOpenLogs: (snippet: SnippetModel) => setLogsTarget(snippet),
      onReset: requestDelete,
      onSaved: handleSaved,
      resetting: deletion.isResetting,
    }),
    [
      closeDetail,
      deletion.isDeleting,
      deletion.isResetting,
      handleInstallDependency,
      handleSaved,
      requestDelete,
      selectedPrefix,
      snippets,
    ],
  )

  const listHasContent = treeNodes.length > 0 || fileDraft !== null
  const visibleHasContent = displayTreeNodes.length > 0 || fileDraft !== null
  const pageEmpty =
    listQuery.isSuccess &&
    snippets.length === 0 &&
    stagedPrefixes.length === 0 &&
    fileDraft === null &&
    folderDraftParent === null &&
    selectedId === null

  const header = (
    <>
      <SnippetsPageHeader
        count={listQuery.isSuccess ? snippets.length : undefined}
        onCreate={() => startInlineCreate(selectedPrefix)}
        onCreateFolder={() => startCreateFolder(selectedPrefix)}
        onImport={() => setImportOpen(true)}
        onRefresh={() => void listQuery.refetch()}
        onUpdateDependencies={() => setDependenciesOpen(true)}
        refreshing={listQuery.isFetching}
      />
      {pageEmpty ? null : (
        <SnippetsTabRow
          onResetPrefix={() => setSelectedPrefix('')}
          onSearchChange={setSearch}
          onSearchExit={() => focusTreePath(focusedPath)}
          search={search}
          searchInputRef={searchInputRef}
          selectedPrefix={selectedPrefix}
        />
      )}
    </>
  )

  return (
    <SnippetsRouteContext.Provider value={routeContextValue}>
      <MasterDetailShell
        detailScopeId={`${FOCUS_SCOPE_ID}-detail`}
        empty={
          pageEmpty ? (
            <SnippetsPageEmpty onCreate={() => startInlineCreate('')} />
          ) : undefined
        }
        emptyDetail={
          <SnippetsOverview
            onCreate={() => startInlineCreate(selectedPrefix)}
            onSelect={selectSnippet}
            snippets={snippets}
            treeNodes={treeNodes}
          />
        }
        header={header}
        list={
          <FocusScope
            className="outline-hidden flex h-full min-h-0 flex-col"
            id={FOCUS_SCOPE_ID}
          >
            {folderDraftParent !== null ? (
              <SnippetFolderDraftForm
                name={folderDraftName}
                onCancel={cancelCreateFolder}
                onChange={setFolderDraftName}
                onCommit={commitCreateFolder}
              />
            ) : null}

            <Scroll
              className="flex-1"
              onDragOver={handleRootDragOver}
              onDrop={handleRootDrop}
            >
              {listQuery.isLoading && !listHasContent ? (
                <SnippetSkeleton />
              ) : !visibleHasContent ? (
                <div className="flex min-h-[12rem] items-center justify-center px-4 text-center text-sm text-fg-subtle">
                  {t('snippets.list.noResults')}
                </div>
              ) : (
                <SnippetList
                  checked={checked}
                  expandedPrefixes={expandedPrefixes}
                  fileActions={rowActions.fileActions}
                  fileDraft={fileDraft}
                  focusedPath={focusedPath}
                  folderActions={rowActions.folderActions}
                  nodes={displayTreeNodes}
                  onDraftCancel={handleDraftCancel}
                  onDraftChange={handleDraftChange}
                  onDraftCommit={handleDraftCommit}
                  onDragEnd={treeDrag.endDrag}
                  onDragStart={treeDrag.startDrag}
                  onDropTo={(targetPrefix) =>
                    void treeDrag.onDropTo(targetPrefix)
                  }
                  onFileContextMenu={rowActions.handleFileContextMenu}
                  onFocusPath={setFocusedPath}
                  onFolderContextMenu={rowActions.handleFolderContextMenu}
                  onRenameCancel={cancelRename}
                  onRenameCommit={commitRename}
                  onSelect={selection.handleFileClick}
                  onSelectFolder={selectFolder}
                  onStartRename={startRename}
                  onToggleFolder={toggleFolder}
                  pendingPaths={pendingPaths}
                  renamingPath={renamingPath}
                  shouldAcceptDrop={treeDrag.isLegalTarget}
                  selectedId={
                    typeof selectedId === 'string' && selectedId !== 'new'
                      ? selectedId
                      : null
                  }
                  selectedPrefix={selectedPrefix}
                />
              )}
            </Scroll>
          </FocusScope>
        }
      />

      <SnippetsDialogs
        compiledTarget={compiledTarget}
        dependenciesOpen={dependenciesOpen}
        importOpen={importOpen}
        installInitialPackages={installInitialPackages}
        installOpen={installOpen}
        logsTarget={logsTarget}
        onCloseCompiled={() => setCompiledTarget(null)}
        onCloseDependencies={() => setDependenciesOpen(false)}
        onCloseImport={() => setImportOpen(false)}
        onCloseInstall={() => {
          setInstallOpen(false)
          setInstallInitialPackages('')
        }}
        onCloseLogs={() => setLogsTarget(null)}
        onImported={(packages) => {
          void invalidateSnippets()
          closeDetail()
          if (packages.length > 0) {
            setInstallInitialPackages(packages.join('\n'))
            setInstallOpen(true)
          }
        }}
      />
      <SnippetMovePicker
        isFolderSource={movePicker?.isFolder ?? false}
        onClose={() => setMovePicker(null)}
        onCommit={handleMoveCommit}
        open={movePicker !== null}
        sourcePaths={movePicker?.paths ?? []}
        treeNodes={treeNodes}
      />
    </SnippetsRouteContext.Provider>
  )
}
