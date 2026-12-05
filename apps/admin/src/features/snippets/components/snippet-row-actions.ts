import {
  ChevronsDownUp,
  ChevronsUpDown,
  Copy,
  ExternalLink,
  FilePlus,
  FolderInput,
  FolderOpen,
  FolderPlus,
  Link as LinkIcon,
  Pencil,
  RotateCcw,
  Trash2,
} from 'lucide-react'

import type { TranslationKey, TranslationValues } from '~/i18n/types'
import type { SnippetModel } from '~/models/snippet'
import { SnippetType } from '~/models/snippet'
import type { ListAction } from '~/ui/list-actions'
import type { ContextMenuItem } from '~/ui/overlay/context-menu'

import type { SnippetTreeFolder } from './SnippetList'

type Translator = (key: TranslationKey, values?: TranslationValues) => string

function isResetBuiltIn(snippet: SnippetModel) {
  return Boolean(snippet.builtIn) && snippet.type === SnippetType.Function
}

export interface BuildFileActionsArgs {
  onCopyPath: (snippet: SnippetModel) => void
  onCopyRawUrl: (snippet: SnippetModel) => void
  onDelete: (snippet: SnippetModel) => void
  onMoveTo: (snippet: SnippetModel) => void
  onOpen: (snippet: SnippetModel) => void
  onOpenExternal: (snippet: SnippetModel) => void
  onRename: (snippet: SnippetModel) => void
  onRevealInParent: (snippet: SnippetModel) => void
  t: Translator
}

export function buildFileActions(
  args: BuildFileActionsArgs,
): ListAction<SnippetModel>[] {
  const { t } = args
  return [
    {
      key: 'open',
      label: t('snippets.menu.open'),
      run: ([snippet]) => args.onOpen(snippet),
    },
    {
      icon: ExternalLink,
      key: 'openExternal',
      label: t('snippets.menu.openExternal'),
      run: ([snippet]) => args.onOpenExternal(snippet),
    },
    {
      icon: LinkIcon,
      key: 'copyRawUrl',
      label: t('snippets.menu.copyRawUrl'),
      run: ([snippet]) => args.onCopyRawUrl(snippet),
    },
    {
      icon: Copy,
      key: 'copyPath',
      label: t('snippets.menu.copyPath'),
      run: ([snippet]) => args.onCopyPath(snippet),
    },
    {
      icon: Pencil,
      key: 'rename',
      label: t('snippets.menu.rename'),
      run: ([snippet]) => args.onRename(snippet),
    },
    {
      icon: FolderInput,
      key: 'moveTo',
      label: t('snippets.menu.moveTo'),
      run: ([snippet]) => args.onMoveTo(snippet),
    },
    {
      icon: FolderOpen,
      key: 'revealInParent',
      label: t('snippets.menu.revealInParent'),
      run: ([snippet]) => args.onRevealInParent(snippet),
    },
    {
      available: ([snippet]) => isResetBuiltIn(snippet),
      danger: true,
      icon: RotateCcw,
      key: 'reset',
      label: t('snippets.editor.action.reset'),
      run: ([snippet]) => args.onDelete(snippet),
    },
    {
      available: ([snippet]) => !isResetBuiltIn(snippet),
      danger: true,
      icon: Trash2,
      key: 'delete',
      label: t('snippets.menu.delete'),
      run: ([snippet]) => args.onDelete(snippet),
    },
  ]
}

export interface BuildFolderActionsArgs {
  onCollapseAll: (folder: SnippetTreeFolder) => void
  onCopyPath: (folder: SnippetTreeFolder) => void
  onDelete: (folder: SnippetTreeFolder) => void
  onExpandAll: (folder: SnippetTreeFolder) => void
  onMoveTo: (folder: SnippetTreeFolder) => void
  onNewFile: (folder: SnippetTreeFolder) => void
  onNewFolder: (folder: SnippetTreeFolder) => void
  onRename: (folder: SnippetTreeFolder) => void
  t: Translator
}

export function buildFolderActions(
  args: BuildFolderActionsArgs,
): ListAction<SnippetTreeFolder>[] {
  const { t } = args
  return [
    {
      icon: FilePlus,
      key: 'newFile',
      label: t('snippets.menu.newFile'),
      run: ([folder]) => args.onNewFile(folder),
    },
    {
      icon: FolderPlus,
      key: 'newFolder',
      label: t('snippets.menu.newFolder'),
      run: ([folder]) => args.onNewFolder(folder),
    },
    {
      icon: Pencil,
      key: 'rename',
      label: t('snippets.menu.rename'),
      run: ([folder]) => args.onRename(folder),
    },
    {
      icon: FolderInput,
      key: 'moveTo',
      label: t('snippets.menu.moveTo'),
      run: ([folder]) => args.onMoveTo(folder),
    },
    {
      icon: Copy,
      key: 'copyPath',
      label: t('snippets.menu.copyPath'),
      run: ([folder]) => args.onCopyPath(folder),
    },
    {
      icon: ChevronsUpDown,
      key: 'expandAll',
      label: t('snippets.menu.expandAll'),
      run: ([folder]) => args.onExpandAll(folder),
    },
    {
      icon: ChevronsDownUp,
      key: 'collapseAll',
      label: t('snippets.menu.collapseAll'),
      run: ([folder]) => args.onCollapseAll(folder),
    },
    {
      danger: true,
      icon: Trash2,
      key: 'delete',
      label: t('snippets.menu.delete'),
      run: ([folder]) => args.onDelete(folder),
    },
  ]
}

export function withDangerDivider(items: ContextMenuItem[]): ContextMenuItem[] {
  const index = items.findIndex(
    (item) => item != null && 'danger' in item && item.danger === true,
  )
  if (index <= 0) return items
  return [
    ...items.slice(0, index),
    { key: 'sep-danger', type: 'divider' },
    ...items.slice(index),
  ]
}

export interface BuildMultiSelectFileMenuItemsArgs {
  count: number
  onDelete: () => void
  onMoveTo: () => void
  t: Translator
}

export function buildMultiSelectFileMenuItems(
  args: BuildMultiSelectFileMenuItemsArgs,
): ContextMenuItem[] {
  const { count, t } = args
  return [
    {
      icon: FolderInput,
      key: 'moveTo',
      label: t('snippets.menu.moveToN', { count }),
      onClick: args.onMoveTo,
    },
    { key: 'sep-1', type: 'divider' },
    {
      danger: true,
      icon: Trash2,
      key: 'delete',
      label: t('snippets.menu.deleteN', { count }),
      onClick: args.onDelete,
    },
  ]
}
