import { Lock } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'

import { useI18n } from '~/i18n'
import type { SnippetModel } from '~/models/snippet'
import type { ListAction, ListRowSelectMode } from '~/ui/list-actions'
import { ListRow, RowActions } from '~/ui/list-actions'
import { TextInput } from '~/ui/primitives/text-field'
import { cn } from '~/utils/cn'

import { getSnippetTypeIcon } from '../utils/snippet-type-icon'

interface SnippetFileRowProps {
  actions: ListAction<SnippetModel>[]
  busy?: boolean
  checked: boolean
  focusedPath: string | null
  level: number
  multiSelectActive: boolean
  onContextMenu?: (snippet: SnippetModel) => void
  onDragEnd?: () => void
  onDragStart?: (path: string, kind: 'file') => void
  onFocus?: () => void
  onRenameCancel: () => void
  onRenameCommit: (path: string, draft: string) => void
  onSelect: (mode: ListRowSelectMode) => void
  onStartRename: (path: string) => void
  renamingPath: string | null
  selected: boolean
  snippet: SnippetModel
}

export function SnippetFileRow(props: SnippetFileRowProps) {
  const { t } = useI18n()
  const { snippet } = props
  const { color: iconColor, Icon } = getSnippetTypeIcon(snippet.type)
  const disabled = snippet.enable === false
  const fileName = snippet.path.split('/').at(-1) || snippet.path
  const isFocused = props.focusedPath === snippet.path
  const isRenaming = props.renamingPath === snippet.path

  return (
    <div
      aria-busy={props.busy ? 'true' : undefined}
      aria-checked={props.multiSelectActive ? props.checked : undefined}
      aria-level={props.level + 1}
      aria-selected={isFocused}
      data-checked={props.checked ? 'true' : undefined}
      data-tree-path={snippet.path}
      draggable={!isRenaming}
      onContextMenu={(event) => {
        if (!props.onContextMenu) return
        event.preventDefault()
        props.onFocus?.()
        props.onContextMenu(snippet)
      }}
      onDragEnd={() => props.onDragEnd?.()}
      onDragStart={(event) => {
        if (isRenaming) {
          event.preventDefault()
          return
        }
        event.dataTransfer.setData('application/x-snippet-path', snippet.path)
        event.dataTransfer.effectAllowed = 'move'
        props.onDragStart?.(snippet.path, 'file')
      }}
      role="treeitem"
      tabIndex={isFocused ? 0 : -1}
    >
      <ListRow
        ariaCurrent={props.selected}
        className={cn(
          'group flex h-8 w-full cursor-pointer items-center gap-1.5 pl-2 pr-1 transition-colors',
          'hover:bg-surface-inset',
          props.selected &&
            'bg-surface-inset shadow-[inset_2px_0_0_var(--color-accent)]',
          props.checked &&
            'bg-accent-soft shadow-[inset_2px_0_0_var(--color-accent)] hover:bg-accent-soft',
        )}
        dataId={snippet.id}
        onSelect={(mode) => {
          if (isRenaming) return
          props.onFocus?.()
          props.onSelect(mode)
        }}
        selected={props.selected}
      >
        {props.level > 0 ? (
          <span
            aria-hidden="true"
            className="shrink-0"
            style={{ width: 25 + props.level * 14 }}
          />
        ) : (
          <span aria-hidden="true" className="w-[25px] shrink-0" />
        )}
        <Icon aria-hidden="true" className={cn('size-3 shrink-0', iconColor)} />
        {isRenaming ? (
          <FileRenameField
            ariaLabel={t('snippets.aria.renaming', { name: fileName })}
            onCancel={props.onRenameCancel}
            onCommit={(draft) => props.onRenameCommit(snippet.path, draft)}
            originalName={fileName}
          />
        ) : (
          <span
            className={cn(
              'min-w-0 flex-1 truncate text-sm',
              disabled ? 'text-fg-subtle line-through' : 'text-fg-muted',
              props.selected && 'font-medium text-fg',
            )}
            onDoubleClick={(event) => {
              event.stopPropagation()
              props.onStartRename(snippet.path)
            }}
          >
            {fileName || t('snippets.list.unnamed')}
          </span>
        )}
        {snippet.private ? (
          <Lock aria-hidden="true" className="size-3 shrink-0 text-fg-subtle" />
        ) : null}
        {isRenaming ? null : (
          <RowActions actions={props.actions} target={snippet} />
        )}
      </ListRow>
    </div>
  )
}

interface FileRenameFieldProps {
  ariaLabel: string
  onCancel: () => void
  onCommit: (draft: string) => void
  originalName: string
}

function FileRenameField(props: FileRenameFieldProps) {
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
        const firstDot = el.value.indexOf('.')
        const end = firstDot <= 0 ? el.value.length : firstDot
        el.setSelectionRange(0, end)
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
