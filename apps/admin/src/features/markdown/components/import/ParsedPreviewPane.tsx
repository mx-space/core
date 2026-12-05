import { AlertTriangle, RotateCcw, Trash2 } from 'lucide-react'

import { useI18n } from '~/i18n'
import { Button } from '~/ui/primitives/button'
import { DateTimePicker } from '~/ui/primitives/datetime-picker'
import { MarkdownRender } from '~/ui/primitives/markdown-render'
import { Scroll } from '~/ui/primitives/scroll'
import { TextInput } from '~/ui/primitives/text-field'
import { cn } from '~/utils/cn'

import type { ParsedItem } from '../../types/markdown'

type MetaEdits = Partial<NonNullable<ParsedItem['meta']>>

interface ParsedPreviewPaneProps {
  edits: MetaEdits | undefined
  failed: boolean
  failureReason?: string
  invalid: boolean
  item: ParsedItem
  onEdit: (filename: string, partial: MetaEdits) => void
  onRemove: (filename: string) => void
  onResetEdits: (filename: string) => void
}

function slugify(value: string): string {
  return value
    .normalize('NFKD')
    .toLowerCase()
    .replaceAll(/[^a-z0-9\p{Script=Han}]+/gu, '-')
    .replaceAll(/^-+|-+$/g, '')
}

function toDatetimeLocal(value: string | undefined): string {
  if (!value) return ''
  const d = new Date(value)
  if (Number.isNaN(d.getTime())) return ''
  const offset = new Date(d.getTime() - d.getTimezoneOffset() * 60000)
  return offset.toISOString().slice(0, 16)
}

function fromDatetimeLocal(value: string): string {
  if (!value) return ''
  const d = new Date(value)
  return Number.isNaN(d.getTime()) ? '' : d.toISOString()
}

export function ParsedPreviewPane(props: ParsedPreviewPaneProps) {
  const { t } = useI18n()
  const meta = props.item.meta ?? {}
  const edits = props.edits ?? {}
  const title = edits.title ?? meta.title ?? ''
  const slug = edits.slug ?? meta.slug ?? ''
  const date = edits.date ?? meta.date ?? ''
  const charCount = props.item.text.length

  if (props.failed) {
    return (
      <div className="flex h-full min-h-0 flex-col">
        <div className="flex h-10 shrink-0 items-center border-b border-border px-4 text-sm text-fg-muted">
          <span className="truncate font-medium">{props.item.filename}</span>
        </div>
        <div className="flex flex-1 flex-col items-center justify-center gap-3 p-6 text-center">
          <div className="flex size-12 items-center justify-center rounded-full bg-danger-soft text-danger">
            <AlertTriangle aria-hidden="true" className="size-6" />
          </div>
          <h3 className="text-base font-medium text-fg">
            {t('markdown.import.failPane.title')}
          </h3>
          {props.failureReason ? (
            <p className="max-w-md text-xs text-fg-subtle">
              {props.failureReason}
            </p>
          ) : null}
          <Button
            className="mt-2"
            onClick={() => props.onRemove(props.item.filename)}
            type="button"
            variant="subtle"
          >
            <Trash2 aria-hidden="true" className="size-4" />
            {t('markdown.import.removeRow')}
          </Button>
        </div>
      </div>
    )
  }

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex h-10 shrink-0 items-center justify-between gap-3 border-b border-border px-4">
        <div className="flex min-w-0 items-baseline gap-2">
          <span className="truncate text-sm font-medium text-fg">
            {props.item.filename}
          </span>
          <span className="shrink-0 text-xs tabular-nums text-fg-subtle">
            {charCount.toLocaleString()}
          </span>
        </div>
        {props.edits ? (
          <button
            className="inline-flex items-center gap-1 rounded px-2 py-1 text-xs text-fg-subtle transition-colors hover:bg-surface-inset hover:text-fg"
            onClick={() => props.onResetEdits(props.item.filename)}
            type="button"
          >
            <RotateCcw aria-hidden="true" className="size-3.5" />
            {t('markdown.import.resetEdits')}
          </button>
        ) : null}
      </div>

      <Scroll className="flex-1">
        <div className="space-y-5 p-4">
          <div className="space-y-4">
            <div className="grid gap-1.5">
              <label
                className={cn(
                  'text-xs font-medium',
                  props.invalid && !title.trim()
                    ? 'text-danger'
                    : 'text-fg-subtle',
                )}
                htmlFor={`md-title-${props.item.filename}`}
              >
                title{' '}
                {props.invalid && !title.trim() ? (
                  <span className="text-danger"> *</span>
                ) : null}
              </label>
              <TextInput
                controlClassName={cn(
                  props.invalid && !title.trim() && 'border-danger',
                )}
                id={`md-title-${props.item.filename}`}
                onChange={(value) =>
                  props.onEdit(props.item.filename, { title: value })
                }
                placeholder={meta.title ?? props.item.filename}
                value={title}
              />
            </div>

            <div className="grid gap-1.5">
              <label
                className={cn(
                  'text-xs font-medium',
                  props.invalid && !slug.trim()
                    ? 'text-danger'
                    : 'text-fg-subtle',
                )}
                htmlFor={`md-slug-${props.item.filename}`}
              >
                slug
              </label>
              <div className="flex items-center gap-2">
                <TextInput
                  className="flex-1"
                  controlClassName={cn(
                    'font-mono',
                    props.invalid && !slug.trim() && 'border-danger',
                  )}
                  id={`md-slug-${props.item.filename}`}
                  onChange={(value) =>
                    props.onEdit(props.item.filename, { slug: value })
                  }
                  placeholder={
                    meta.slug ?? slugify(title || (meta.title ?? ''))
                  }
                  value={slug}
                />
                <button
                  aria-label={t('markdown.import.regenSlug')}
                  className="inline-flex h-9 items-center gap-1 rounded border border-border bg-surface-card px-2 text-xs text-fg-muted transition-colors hover:bg-surface-inset hover:text-fg disabled:opacity-50"
                  disabled={!title.trim()}
                  onClick={() =>
                    props.onEdit(props.item.filename, {
                      slug: slugify(title || (meta.title ?? '')),
                    })
                  }
                  type="button"
                >
                  <RotateCcw aria-hidden="true" className="size-3.5" />
                </button>
              </div>
            </div>

            <div className="grid gap-1.5">
              <label
                className="text-xs font-medium text-fg-subtle"
                htmlFor={`md-date-${props.item.filename}`}
              >
                date
              </label>
              <DateTimePicker
                id={`md-date-${props.item.filename}`}
                onChange={(value) =>
                  props.onEdit(props.item.filename, {
                    date: fromDatetimeLocal(value),
                  })
                }
                value={toDatetimeLocal(date)}
              />
            </div>
          </div>

          <div className="space-y-2">
            <div className="text-xs font-medium uppercase tracking-wide text-fg-subtle">
              {t('markdown.import.preview')}
            </div>
            <div className="max-h-[50svh] overflow-y-auto rounded border border-border bg-background p-4">
              <MarkdownRender text={props.item.text} />
            </div>
          </div>
        </div>
      </Scroll>
    </div>
  )
}
