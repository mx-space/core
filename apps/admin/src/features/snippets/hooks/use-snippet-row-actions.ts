import type { Dispatch, SetStateAction } from 'react'
import { useCallback, useMemo } from 'react'
import { toast } from 'sonner'

import { useI18n } from '~/i18n'
import type { SnippetModel } from '~/models/snippet'
import { confirmDialog } from '~/ui/feedback/confirm'
import { buildMenuItemsFromActions } from '~/ui/list-actions'
import { showContextMenu } from '~/ui/overlay/context-menu'

import {
  buildFileActions,
  buildFolderActions,
  buildMultiSelectFileMenuItems,
  withDangerDivider,
} from '../components/snippet-row-actions'
import type { SnippetTreeFolder } from '../components/SnippetList'
import {
  collectDescendantFolderPaths,
  countDescendantFiles,
} from '../components/SnippetList'
import {
  buildSnippetExternalUrl,
  getParentPrefix,
} from '../utils/snippet-tree-paths'

export interface SnippetMovePickerState {
  isFolder: boolean
  paths: string[]
}

interface UseSnippetRowActionsArgs {
  checked: Set<string>
  clearChecked: () => void
  deleteFolder: (path: string) => void
  requestDelete: (snippet: SnippetModel) => void
  runBatchDelete: () => Promise<void>
  selectSnippet: (snippet: SnippetModel) => void
  setExpandedPrefixes: Dispatch<SetStateAction<Record<string, boolean>>>
  setFocusedPath: (path: string | null) => void
  setMovePicker: (state: SnippetMovePickerState | null) => void
  setSelectedPrefix: (prefix: string) => void
  startCreateFolder: (prefix: string) => void
  startInlineCreate: (prefix: string) => void
  startRename: (path: string) => void
}

export function useSnippetRowActions(args: UseSnippetRowActionsArgs) {
  const { t } = useI18n()
  const {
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
  } = args

  const copyToClipboard = useCallback(
    async (value: string) => {
      try {
        await navigator.clipboard.writeText(value)
        toast.success(t('snippets.toast.copied'))
      } catch {
        toast.error(t('snippets.toast.copyFailed'))
      }
    },
    [t],
  )

  const setDescendantsExpanded = useCallback(
    (folder: SnippetTreeFolder, expanded: boolean) => {
      const paths = collectDescendantFolderPaths(folder)
      setExpandedPrefixes((current) => {
        const next = { ...current }
        for (const path of paths) next[path] = expanded
        return next
      })
    },
    [setExpandedPrefixes],
  )

  const fileActions = useMemo(
    () =>
      buildFileActions({
        onCopyPath: (snippet) => void copyToClipboard(snippet.path),
        onCopyRawUrl: (snippet) =>
          void copyToClipboard(buildSnippetExternalUrl(snippet)),
        onDelete: requestDelete,
        onMoveTo: (snippet) =>
          setMovePicker({ isFolder: false, paths: [snippet.path] }),
        onOpen: selectSnippet,
        onOpenExternal: (snippet) =>
          window.open(buildSnippetExternalUrl(snippet), '_blank'),
        onRename: (snippet) => startRename(snippet.path),
        onRevealInParent: (snippet) => {
          const parent = getParentPrefix(snippet.path)
          setSelectedPrefix(parent)
          setFocusedPath(parent || snippet.path)
        },
        t,
      }),
    [
      copyToClipboard,
      requestDelete,
      selectSnippet,
      setFocusedPath,
      setMovePicker,
      setSelectedPrefix,
      startRename,
      t,
    ],
  )

  const folderActions = useMemo(
    () =>
      buildFolderActions({
        onCollapseAll: (folder) => setDescendantsExpanded(folder, false),
        onCopyPath: (folder) => void copyToClipboard(folder.path),
        onDelete: (folder) => {
          void (async () => {
            const confirmed = await confirmDialog({
              destructive: true,
              title: t('snippets.confirm.delete', {
                name: `${folder.path} (${countDescendantFiles(folder)})`,
              }),
            })
            if (!confirmed) return
            deleteFolder(folder.path)
          })()
        },
        onExpandAll: (folder) => setDescendantsExpanded(folder, true),
        onMoveTo: (folder) =>
          setMovePicker({ isFolder: true, paths: [folder.path] }),
        onNewFile: (folder) => startInlineCreate(folder.path),
        onNewFolder: (folder) => startCreateFolder(folder.path),
        onRename: (folder) => startRename(folder.path),
        t,
      }),
    [
      copyToClipboard,
      deleteFolder,
      setDescendantsExpanded,
      setMovePicker,
      startCreateFolder,
      startInlineCreate,
      startRename,
      t,
    ],
  )

  const handleFileContextMenu = useCallback(
    (snippet: SnippetModel) => {
      if (checked.has(snippet.path) && checked.size > 1) {
        showContextMenu(
          buildMultiSelectFileMenuItems({
            count: checked.size,
            onDelete: () => void runBatchDelete(),
            onMoveTo: () =>
              setMovePicker({ isFolder: false, paths: [...checked] }),
            t,
          }),
        )
        return
      }
      if (checked.size > 0 && !checked.has(snippet.path)) clearChecked()
      showContextMenu(
        withDangerDivider(buildMenuItemsFromActions(fileActions, snippet)),
      )
    },
    [checked, clearChecked, fileActions, runBatchDelete, setMovePicker, t],
  )

  const handleFolderContextMenu = useCallback(
    (folder: SnippetTreeFolder) => {
      showContextMenu(
        withDangerDivider(buildMenuItemsFromActions(folderActions, folder)),
      )
    },
    [folderActions],
  )

  return {
    fileActions,
    folderActions,
    handleFileContextMenu,
    handleFolderContextMenu,
  }
}
