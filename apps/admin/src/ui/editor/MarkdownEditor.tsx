import { Upload } from 'lucide-react'
import type {
  ClipboardEvent,
  CSSProperties,
  DragEvent,
  KeyboardEvent,
  Ref,
} from 'react'
import { useImperativeHandle, useRef, useState } from 'react'
import { toast } from 'sonner'

import { uploadFile } from '~/api/files'
import { prepareImageFileForUpload } from '~/lib/image-upload-privacy'
import { cn } from '~/utils/cn'

export interface MarkdownEditorHandle {
  focusAt: (offset: number) => void
}

export interface MarkdownEditorProps {
  text: string
  onChange: (value: string) => void
  autoFocus?: boolean
  embedded?: boolean
  enableImageUpload?: boolean
  className?: string
  style?: CSSProperties
  placeholder?: string
  ref?: Ref<MarkdownEditorHandle>
}

let uploadCounter = 0

export function MarkdownEditor(props: MarkdownEditorProps) {
  const {
    text,
    onChange,
    autoFocus,
    embedded,
    enableImageUpload,
    className,
    style,
    placeholder,
    ref,
  } = props

  const textareaRef = useRef<HTMLTextAreaElement>(null)
  const latestTextRef = useRef(text)
  latestTextRef.current = text

  const [isDragging, setIsDragging] = useState(false)
  const dragCounterRef = useRef(0)

  useImperativeHandle(ref, () => ({
    focusAt(offset: number) {
      const el = textareaRef.current
      if (!el) return
      const clamped = Math.max(0, Math.min(offset, el.value.length))
      el.focus()
      el.setSelectionRange(clamped, clamped)
    },
  }))

  const handleImageUpload = async (file: File) => {
    const el = textareaRef.current
    const prepared = await prepareImageFileForUpload(file)
    if (!prepared) return

    const token = `__upload_${Date.now()}_${++uploadCounter}__`
    const marker = `![上传中...](${token})`

    const current = latestTextRef.current
    const start = el ? el.selectionStart : current.length
    const end = el ? el.selectionEnd : current.length
    const before = current.slice(0, start)
    const after = current.slice(end)
    const needsLeadBreak = before.length > 0 && !before.endsWith('\n')
    const insertText = `${needsLeadBreak ? '\n\n' : ''}${marker}`

    const nextWithMarker = `${before}${insertText}${after}`
    latestTextRef.current = nextWithMarker
    onChange(nextWithMarker)

    try {
      const result = await uploadFile(prepared, 'image')
      const replaced = latestTextRef.current.replace(
        marker,
        `![](${result.url})`,
      )
      latestTextRef.current = replaced
      onChange(replaced)
    } catch {
      toast.error('图片上传失败')
      const cleaned = latestTextRef.current
        .replace(`\n\n${marker}`, '')
        .replace(marker, '')
      latestTextRef.current = cleaned
      onChange(cleaned)
    }
  }

  const handleKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key !== 'Tab') return
    event.preventDefault()
    const el = event.currentTarget
    const start = el.selectionStart
    const end = el.selectionEnd
    const next = `${text.slice(0, start)}  ${text.slice(end)}`
    onChange(next)
    window.requestAnimationFrame(() => {
      el.setSelectionRange(start + 2, start + 2)
    })
  }

  const handlePaste = (event: ClipboardEvent<HTMLTextAreaElement>) => {
    if (!enableImageUpload) return
    const items = event.clipboardData?.items
    if (!items) return
    const imageFiles: File[] = []
    for (const item of items) {
      if (item.type.startsWith('image/')) {
        const file = item.getAsFile()
        if (file) imageFiles.push(file)
      }
    }
    if (imageFiles.length === 0) return
    event.preventDefault()
    for (const file of imageFiles) {
      void handleImageUpload(file)
    }
  }

  const hasImagePayload = (dataTransfer: DataTransfer | null) => {
    if (!dataTransfer?.items) return false
    for (const item of dataTransfer.items) {
      if (item.type.startsWith('image/')) return true
    }
    return false
  }

  const handleDragEnter = (event: DragEvent<HTMLDivElement>) => {
    if (!enableImageUpload || !hasImagePayload(event.dataTransfer)) return
    event.preventDefault()
    dragCounterRef.current++
    setIsDragging(true)
  }

  const handleDragOver = (event: DragEvent<HTMLDivElement>) => {
    if (!enableImageUpload || !hasImagePayload(event.dataTransfer)) return
    event.preventDefault()
  }

  const handleDragLeave = () => {
    if (!enableImageUpload) return
    dragCounterRef.current = Math.max(0, dragCounterRef.current - 1)
    if (dragCounterRef.current === 0) setIsDragging(false)
  }

  const handleDrop = (event: DragEvent<HTMLDivElement>) => {
    if (!enableImageUpload) return
    dragCounterRef.current = 0
    setIsDragging(false)
    const files = event.dataTransfer?.files
    if (!files || files.length === 0) return
    const imageFiles = Array.from(files).filter((f) =>
      f.type.startsWith('image/'),
    )
    if (imageFiles.length === 0) return
    event.preventDefault()
    for (const file of imageFiles) {
      void handleImageUpload(file)
    }
  }

  return (
    <div
      className="relative flex w-full flex-1 flex-col"
      onDragEnter={handleDragEnter}
      onDragLeave={handleDragLeave}
      onDragOver={handleDragOver}
      onDrop={handleDrop}
    >
      <textarea
        autoFocus={autoFocus}
        className={cn(
          'w-full flex-1 resize-y bg-transparent font-mono text-sm leading-7 text-fg outline-none placeholder:text-fg-subtle',
          embedded ? 'min-h-40 px-3 py-2' : 'min-h-136 px-0 py-6 phone:py-3',
          className,
        )}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={handleKeyDown}
        onPaste={handlePaste}
        placeholder={placeholder}
        ref={textareaRef}
        spellCheck={false}
        style={style}
        value={text}
      />
      {isDragging ? (
        <div className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center rounded-lg bg-surface-card/80 backdrop-blur-xs">
          <div className="flex flex-col items-center gap-3 rounded-xl border border-border bg-surface-card px-10 py-6 shadow-lg">
            <Upload className="size-8 text-fg-muted" strokeWidth={1.5} />
            <span className="text-sm font-medium text-fg">松开以上传图片</span>
          </div>
        </div>
      ) : null}
    </div>
  )
}
