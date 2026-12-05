import { useEffect, useRef } from 'react'

import { useI18n } from '~/i18n'
import type { SnippetType } from '~/models/snippet'
import { TextInput } from '~/ui/primitives/text-field'
import { cn } from '~/utils/cn'

import { getSnippetTypeIcon } from '../utils/snippet-type-icon'

interface SnippetFileDraftRowProps {
  level: number
  name: string
  type: SnippetType
  onChange: (name: string) => void
  onCommit: () => void
  onCancel: () => void
}

export function SnippetFileDraftRow(props: SnippetFileDraftRowProps) {
  const { t } = useI18n()
  const { color: iconColor, Icon } = getSnippetTypeIcon(props.type)
  const inputRef = useRef<HTMLInputElement>(null)
  const committedRef = useRef(false)

  useEffect(() => {
    const el = inputRef.current
    if (!el) return
    // Reclaim focus from Base UI's menu focus-restore by retrying for ~300ms.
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
    props.onCommit()
  }

  return (
    <div
      aria-level={props.level + 1}
      className="flex h-8 w-full items-center gap-1.5 px-2"
      role="treeitem"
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
      <TextInput
        aria-label={t('snippets.list.newFile')}
        autoComplete="off"
        controlClassName="h-7 min-w-0 flex-1 px-1.5 text-sm focus:border-border-strong focus:ring-0"
        onBlur={commit}
        onChange={props.onChange}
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
        value={props.name}
      />
    </div>
  )
}
