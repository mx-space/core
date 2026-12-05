import { useQuery } from '@tanstack/react-query'
import { ChevronDown, Loader2, X } from 'lucide-react'
import { useMemo, useState } from 'react'

import type { CommentRefType } from '~/api/comments'
import { getCommentSourceCandidates } from '~/api/comments'
import { useI18n } from '~/i18n'
import { adminQueryKeys } from '~/query/keys'
import { Button } from '~/ui/primitives/button'
import { Combobox } from '~/ui/primitives/combobox'
import { Scroll } from '~/ui/primitives/scroll'
import { cn } from '~/utils/cn'

import type { RefTypeFilter } from './FilterStrip'

export function CommentFilterPanel(props: {
  refType: RefTypeFilter
  onRefTypeChange: (next: RefTypeFilter) => void
  sourceLabel?: string
  onClearSource?: () => void
  sourceRefType?: CommentRefType
  refId?: string
  onSourceSelect: (source: {
    id: string
    title: string
    type: CommentRefType
  }) => void
  onSourceClear: () => void
  total?: number
}) {
  const { format, t } = useI18n()
  const REF_TYPES: ReadonlyArray<RefTypeFilter> = [
    'all',
    'post',
    'note',
    'page',
  ]

  return (
    <div className="w-72 space-y-3 text-sm" data-testid="comments-filter-panel">
      <div className="space-y-1.5">
        <p className="text-xs font-semibold uppercase tracking-wide text-fg-subtle">
          {t('comments.filter.refTypeLabel')}
        </p>
        <div className="flex flex-wrap items-center gap-1">
          {REF_TYPES.map((value) => {
            const isActive = props.refType === value
            const label =
              value === 'all'
                ? t('comments.filter.allSources')
                : t(`comments.refType.${value}` as const)
            return (
              <button
                aria-pressed={isActive}
                className={cn(
                  'inline-flex h-7 items-center rounded-full px-3 text-xs font-medium transition-colors',
                  'focus-visible:outline-hidden focus-visible:ring-[3px] focus-visible:ring-accent/15',
                  isActive
                    ? 'bg-accent-soft text-accent'
                    : 'text-fg-muted hover:bg-surface-inset hover:text-fg',
                )}
                data-testid={`comments-reftype-${value}`}
                key={value}
                onClick={() => props.onRefTypeChange(value)}
                type="button"
              >
                {label}
              </button>
            )
          })}
        </div>
      </div>

      <div className="space-y-1.5">
        <p className="text-xs font-semibold uppercase tracking-wide text-fg-subtle">
          {t('comments.filter.sourceLabel')}
        </p>
        <CommentSourceCombobox
          fluid
          onClear={props.onSourceClear}
          onSelect={props.onSourceSelect}
          refId={props.refId}
          refType={props.sourceRefType}
        />
        {props.sourceLabel ? (
          <div
            className="flex items-center gap-1"
            data-testid="comments-source-chip"
          >
            <span className="inline-flex h-7 min-w-0 items-center gap-1 rounded-full bg-accent-soft px-3 text-xs font-medium text-accent">
              <span className="max-w-[14rem] truncate">
                {props.sourceLabel}
              </span>
              {props.onClearSource ? (
                <button
                  aria-label={t('comments.filter.clearSource')}
                  className="inline-flex size-4 items-center justify-center rounded-full text-accent hover:bg-accent/15 focus-visible:outline-hidden focus-visible:ring-[3px] focus-visible:ring-accent/15"
                  data-testid="comments-source-chip-clear"
                  onClick={props.onClearSource}
                  type="button"
                >
                  <X aria-hidden="true" className="size-3" />
                </button>
              ) : null}
            </span>
          </div>
        ) : null}
      </div>

      {props.total != null ? (
        <div className="border-t border-border pt-2 text-xs tabular-nums text-fg-subtle">
          {t('comments.list.totalCount', {
            count: format.number(props.total),
          })}
        </div>
      ) : null}
    </div>
  )
}

function CommentSourceCombobox(props: {
  onClear: () => void
  onSelect: (source: {
    id: string
    title: string
    type: CommentRefType
  }) => void
  refId?: string
  refType?: CommentRefType
  fluid?: boolean
}) {
  const { t } = useI18n()
  const [input, setInput] = useState('')
  const sourceQuery = useQuery({
    queryFn: () =>
      getCommentSourceCandidates({
        refType: props.refType,
        search: input.trim() || undefined,
        size: 20,
      }),
    queryKey: adminQueryKeys.comments.sourceCandidates({
      refType: props.refType,
      search: input.trim(),
    }),
  })
  const items = useMemo(
    () =>
      (sourceQuery.data?.data ?? []).map((item) => ({
        id: item.id,
        label: item.title || item.id,
        type: item.type,
      })),
    [sourceQuery.data],
  )

  return (
    <div className="flex min-w-0 items-center gap-1">
      <Combobox
        autoComplete="none"
        inputValue={input}
        items={items}
        onInputValueChange={setInput}
        onValueChange={(next) => {
          if (!next || typeof next !== 'object') return
          const source = next as {
            id: string
            label: string
            type: CommentRefType
          }
          props.onSelect({
            id: source.id,
            title: source.label,
            type: source.type,
          })
          setInput(source.label)
        }}
        value={null}
      >
        <Combobox.Control className={props.fluid ? 'w-full' : 'w-40'}>
          <Combobox.Input
            aria-label={t('comments.filter.sourceLabel')}
            className="h-8 text-xs"
            placeholder={
              props.refId
                ? t('comments.filter.sourceSelected')
                : t('comments.filter.sourcePlaceholder')
            }
          />
          <Combobox.Trigger aria-label={t('comments.filter.sourceLabel')}>
            {sourceQuery.isFetching ? (
              <Loader2 aria-hidden="true" className="size-4 animate-spin" />
            ) : (
              <ChevronDown aria-hidden="true" className="size-4" />
            )}
          </Combobox.Trigger>
        </Combobox.Control>
        <Combobox.Content>
          <Combobox.Empty>{t('comments.filter.noSources')}</Combobox.Empty>
          <Scroll
            className="max-h-72"
            innerClassName="p-1"
            viewportClassName="max-h-72"
          >
            <Combobox.List>
              {(item: { id: string; label: string; type: CommentRefType }) => (
                <Combobox.Item key={`${item.type}:${item.id}`} value={item}>
                  <span className="truncate">{item.label}</span>
                  <span className="ml-2 text-xs uppercase text-fg-subtle">
                    {item.type}
                  </span>
                </Combobox.Item>
              )}
            </Combobox.List>
          </Scroll>
        </Combobox.Content>
      </Combobox>
      {props.refId ? (
        <Button
          aria-label={t('comments.filter.clearSource')}
          className="h-8 px-2"
          onClick={() => {
            props.onClear()
            setInput('')
          }}
          type="button"
          variant="subtle"
        >
          <X aria-hidden="true" className="size-3.5" />
        </Button>
      ) : null}
    </div>
  )
}
