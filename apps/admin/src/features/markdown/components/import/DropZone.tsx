import { Loader2, Upload } from 'lucide-react'
import { useRef, useState } from 'react'
import type { ChangeEvent, DragEvent, KeyboardEvent } from 'react'

import { useI18n } from '~/i18n'
import { cn } from '~/utils/cn'

interface DropZoneProps {
  disabled?: boolean
  mode: 'compact' | 'large'
  onFiles: (files: File[]) => void
  parsing?: boolean
}

export function DropZone(props: DropZoneProps) {
  const { t } = useI18n()
  const inputRef = useRef<HTMLInputElement>(null)
  const [dragActive, setDragActive] = useState(false)
  const isLarge = props.mode === 'large'
  const disabled = props.disabled || props.parsing

  const openPicker = () => {
    if (disabled) return
    inputRef.current?.click()
  }

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault()
      openPicker()
    }
  }

  const onInputChange = (event: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files ?? [])
    if (files.length > 0) props.onFiles(files)
    if (inputRef.current) inputRef.current.value = ''
  }

  const onDragOver = (event: DragEvent<HTMLDivElement>) => {
    if (disabled) return
    event.preventDefault()
    setDragActive(true)
  }

  const onDragLeave = () => setDragActive(false)

  const onDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault()
    setDragActive(false)
    if (disabled) return
    const files = Array.from(event.dataTransfer.files)
    if (files.length > 0) props.onFiles(files)
  }

  const baseClass = cn(
    'group relative flex cursor-pointer items-center transition-colors',
    'border-2 border-dashed border-border-strong bg-surface-inset text-fg-muted',
    !disabled && 'hover:border-fg-subtle',
    dragActive && 'border-accent bg-accent-soft',
    disabled && 'cursor-not-allowed opacity-70',
    isLarge
      ? 'h-full w-full flex-col justify-center rounded px-6 py-8 text-center'
      : 'h-12 justify-center gap-2 rounded px-3 text-xs',
  )

  return (
    <div
      aria-busy={props.parsing}
      className={baseClass}
      onClick={openPicker}
      onDragLeave={onDragLeave}
      onDragOver={onDragOver}
      onDrop={onDrop}
      onKeyDown={onKeyDown}
      role="button"
      tabIndex={disabled ? -1 : 0}
    >
      {props.parsing ? (
        <>
          <Loader2
            aria-hidden="true"
            className={cn(
              'animate-spin text-fg-subtle',
              isLarge ? 'mb-3 size-9' : 'size-4',
            )}
          />
          <span className={cn(isLarge ? 'text-sm font-medium' : 'text-xs')}>
            {t('markdown.import.parsing')}
          </span>
        </>
      ) : isLarge ? (
        <>
          <Upload
            aria-hidden="true"
            className="mb-3 size-9 text-fg-subtle transition-colors group-hover:text-fg-muted"
          />
          <p className="mb-1 text-sm font-medium text-fg-muted">
            {t('markdown.import.empty')}
          </p>
          <p className="text-xs text-fg-subtle">
            {t('markdown.import.dropSecondary')}
          </p>
        </>
      ) : (
        <>
          <Upload aria-hidden="true" className="size-4 text-fg-subtle" />
          <span className="font-medium text-fg-muted">
            {t('markdown.import.append')}
          </span>
          <span className="text-fg-subtle">·</span>
          <span>{t('markdown.import.appendHint')}</span>
        </>
      )}
      <input
        accept=".md,.markdown"
        className="hidden"
        multiple
        onChange={onInputChange}
        ref={inputRef}
        type="file"
      />
    </div>
  )
}
