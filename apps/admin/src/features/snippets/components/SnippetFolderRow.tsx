import { ChevronDown, ChevronRight, Folder, FolderOpen } from 'lucide-react'
import type { DragEvent } from 'react'
import { useEffect, useRef, useState } from 'react'

import { useI18n } from '~/i18n'
import type { ListAction } from '~/ui/list-actions'
import { RowActions } from '~/ui/list-actions'
import { TextInput } from '~/ui/primitives/text-field'
import { cn } from '~/utils/cn'

import type { SnippetTreeFolder } from './SnippetList'

interface SnippetFolderRowProps {
  actions: ListAction<SnippetTreeFolder>[]
  busy?: boolean
  children: React.ReactNode
  expanded: boolean
  focusedPath: string | null
  folder: SnippetTreeFolder
  level: number
  onContextMenu?: (folder: SnippetTreeFolder) => void
  onDragEnd?: () => void
  onDragStart?: (path: string, kind: 'folder') => void
  onDropTo?: (targetPrefix: string) => void
  onFocus?: () => void
  onRenameCancel: () => void
  onRenameCommit: (path: string, draft: string) => void
  onSelectFolder: (prefix: string) => void
  onStartRename: (path: string) => void
  onToggleFolder: (prefix: string) => void
  renamingPath: string | null
  selected: boolean
  shouldAcceptDrop?: (targetPrefix: string) => boolean
}

export function SnippetFolderRow(props: SnippetFolderRowProps) {
  const { folder } = props
  const { t } = useI18n()
  const isFocused = props.focusedPath === folder.path
  const isRenaming = props.renamingPath === folder.path
  const [isDropTarget, setIsDropTarget] = useState(false)

  const handleDragOver = (event: DragEvent<HTMLDivElement>) => {
    if (!props.shouldAcceptDrop) return
    if (!props.shouldAcceptDrop(folder.path)) return
    event.preventDefault()
    event.stopPropagation()
    event.dataTransfer.dropEffect = 'move'
    if (!isDropTarget) setIsDropTarget(true)
  }
  const handleDragLeave = (event: DragEvent<HTMLDivElement>) => {
    // Only clear when leaving the row itself, not when crossing into children.
    if (event.currentTarget.contains(event.relatedTarget as Node | null)) return
    setIsDropTarget(false)
  }
  const handleDrop = (event: DragEvent<HTMLDivElement>) => {
    if (!props.onDropTo) return
    if (!props.shouldAcceptDrop?.(folder.path)) return
    event.preventDefault()
    event.stopPropagation()
    setIsDropTarget(false)
    props.onDropTo(folder.path)
  }

  return (
    <div>
      <div
        aria-busy={props.busy ? 'true' : undefined}
        aria-expanded={props.expanded}
        aria-level={props.level + 1}
        aria-selected={isFocused}
        className={cn(
          'group flex h-8 w-full select-none items-center gap-1.5 pr-1 text-sm transition-colors',
          'hover:bg-surface-inset',
          props.selected ? 'bg-surface-inset text-fg' : 'text-fg-muted',
          isDropTarget &&
            'bg-accent-soft ring-accent/40 ring-1 ring-inset hover:bg-accent-soft',
        )}
        data-drop-target={isDropTarget ? 'true' : undefined}
        data-tree-path={folder.path}
        draggable={!isRenaming}
        onContextMenu={(event) => {
          if (!props.onContextMenu) return
          event.preventDefault()
          props.onFocus?.()
          props.onContextMenu(folder)
        }}
        onDragEnd={() => {
          setIsDropTarget(false)
          props.onDragEnd?.()
        }}
        onDragLeave={handleDragLeave}
        onDragOver={handleDragOver}
        onDragStart={(event) => {
          if (isRenaming) {
            event.preventDefault()
            return
          }
          event.dataTransfer.setData('application/x-snippet-path', folder.path)
          event.dataTransfer.effectAllowed = 'move'
          event.stopPropagation()
          props.onDragStart?.(folder.path, 'folder')
        }}
        onDrop={handleDrop}
        role="treeitem"
        style={{ paddingLeft: 8 + props.level * 14 }}
        tabIndex={isFocused ? 0 : -1}
      >
        <button
          aria-label={
            props.expanded
              ? t('snippets.aria.collapseFolder')
              : t('snippets.aria.expandFolder')
          }
          className="flex size-5 shrink-0 items-center justify-center rounded text-fg-subtle hover:bg-surface-card hover:text-fg"
          onClick={() => {
            props.onFocus?.()
            props.onToggleFolder(folder.path)
          }}
          type="button"
        >
          {props.expanded ? (
            <ChevronDown aria-hidden="true" className="size-3.5" />
          ) : (
            <ChevronRight aria-hidden="true" className="size-3.5" />
          )}
        </button>
        {isRenaming ? (
          <FolderRenameField
            ariaLabel={t('snippets.aria.renaming', { name: folder.name })}
            onCancel={props.onRenameCancel}
            onCommit={(draft) => props.onRenameCommit(folder.path, draft)}
            originalName={folder.name}
          />
        ) : (
          <>
            <button
              className="flex min-w-0 flex-1 items-center gap-1.5 text-left"
              onClick={() => {
                props.onFocus?.()
                props.onSelectFolder(folder.path)
                props.onToggleFolder(folder.path)
              }}
              onDoubleClick={() => props.onStartRename(folder.path)}
              type="button"
            >
              {props.expanded ? (
                <FolderOpen
                  aria-hidden="true"
                  className={cn(
                    'size-4',
                    props.selected ? 'text-fg' : 'text-fg-subtle',
                  )}
                />
              ) : (
                <Folder
                  aria-hidden="true"
                  className={cn(
                    'size-4',
                    props.selected ? 'text-fg' : 'text-fg-subtle',
                  )}
                />
              )}
              <span
                className={cn(
                  'min-w-0 flex-1 truncate',
                  props.selected ? 'font-medium text-fg' : 'text-fg-muted',
                )}
              >
                {folder.name}
              </span>
              {folder.staged ? (
                <span
                  aria-label={t('snippets.list.pendingFolder')}
                  className="size-1.5 shrink-0 rounded-full bg-warning"
                  title={t('snippets.list.pendingFolder')}
                />
              ) : null}
              {folder.count > 0 ? (
                <span className="text-xs tabular-nums text-fg-subtle">
                  {folder.count}
                </span>
              ) : null}
            </button>
            <RowActions actions={props.actions} target={folder} />
          </>
        )}
      </div>
      {props.children}
    </div>
  )
}

interface FolderRenameFieldProps {
  ariaLabel: string
  onCancel: () => void
  onCommit: (draft: string) => void
  originalName: string
}

function FolderRenameField(props: FolderRenameFieldProps) {
  const [value, setValue] = useState(props.originalName)
  const inputRef = useRef<HTMLInputElement>(null)
  const committedRef = useRef(false)

  useEffect(() => {
    const el = inputRef.current
    if (!el) return
    let cancelled = false
    let attempts = 0
    const tick = () => {
      if (cancelled) return
      el.focus()
      if (document.activeElement === el) {
        el.setSelectionRange(0, el.value.length)
        return
      }
      attempts += 1
      if (attempts < 8) window.setTimeout(tick, 40)
    }
    window.setTimeout(tick, 0)
    return () => {
      cancelled = true
    }
  }, [])

  const commit = () => {
    if (committedRef.current) return
    committedRef.current = true
    props.onCommit(value)
  }

  return (
    <TextInput
      aria-label={props.ariaLabel}
      autoComplete="off"
      controlClassName="h-7 min-w-0 flex-1 px-1.5 text-sm focus:border-border-strong focus:ring-0"
      onBlur={commit}
      onChange={setValue}
      onKeyDown={(event) => {
        if (event.key === 'Enter') {
          event.preventDefault()
          commit()
        } else if (event.key === 'Escape') {
          event.preventDefault()
          event.stopPropagation()
          committedRef.current = true
          props.onCancel()
        }
      }}
      ref={inputRef}
      spellCheck={false}
      value={value}
    />
  )
}
