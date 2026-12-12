import { ExternalLink, MessageSquare } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'

import { resolveEnrichment } from '~/api/enrichment'
import { useI18n } from '~/i18n'
import type { EnrichmentResult } from '~/models/enrichment'
import type { RecentlyModel } from '~/models/recently'
import type { ListAction, ListRowSelectMode } from '~/ui/list-actions'
import {
  buildMenuItemsFromActions,
  ListRow,
  RowActions,
} from '~/ui/list-actions'
import { Checkbox } from '~/ui/primitives/checkbox'

import { refTypeIcons, refTypeLabelKeys } from '../constants'
import { formatDate } from '../utils/recently'
import { EnrichmentInlineCard, VoteSummary } from './RecentlyPrimitives'

export function RecentlyListItem(props: {
  actions: ReadonlyArray<ListAction<RecentlyModel>>
  cursor: boolean
  item: RecentlyModel
  onEnrichmentUpdate: (url: string, enrichment: EnrichmentResult) => void
  onSelect: (mode: ListRowSelectMode) => void
  onSelectedChange: () => void
  selected: boolean
}) {
  const { t } = useI18n()
  const [retryingUrls, setRetryingUrls] = useState<Set<string>>(() => new Set())
  const totalVotes = props.item.up + props.item.down
  const upPercentage =
    totalVotes > 0 ? Math.round((props.item.up / totalVotes) * 100) : 50
  const RefIcon = props.item.refType ? refTypeIcons[props.item.refType] : null
  const refLabel = props.item.refType
    ? t(refTypeLabelKeys[props.item.refType])
    : null

  const retryEnrichment = async (url: string) => {
    setRetryingUrls((current) => new Set(current).add(url))
    try {
      const result = await resolveEnrichment(url)
      props.onEnrichmentUpdate(url, result)
      toast.success(t('recently.enrichment.refreshed'))
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : t('recently.enrichment.refreshFailed'),
      )
    } finally {
      setRetryingUrls((current) => {
        const next = new Set(current)
        next.delete(url)
        return next
      })
    }
  }

  return (
    <ListRow
      className="group flex gap-3 px-4 py-5 transition-colors hover:bg-surface-inset data-popup-open:bg-surface-inset data-selected:bg-surface-inset"
      cursor={props.cursor}
      dataId={props.item.id}
      leading={
        <Checkbox
          aria-label={t('common.selection.selectItem', {
            name: props.item.content.slice(0, 24),
          })}
          checked={props.selected}
          className="mt-1.5"
          cursor={props.cursor}
          onCheckedChange={props.onSelectedChange}
        />
      }
      menuItems={() => buildMenuItemsFromActions(props.actions, props.item)}
      onSelect={props.onSelect}
      selected={props.selected}
    >
      <div className="min-w-0 flex-1">
        <p className="whitespace-pre-wrap break-words text-base leading-7 text-fg">
          {props.item.content}
        </p>

        {props.item.enrichments &&
        Object.keys(props.item.enrichments).length > 0 ? (
          <div className="mt-3 grid gap-2">
            {Object.entries(props.item.enrichments).map(([url, enrichment]) => (
              <EnrichmentInlineCard
                enrichment={enrichment}
                key={url}
                onRetry={() => retryEnrichment(url)}
                retrying={retryingUrls.has(url)}
                url={url}
              />
            ))}
          </div>
        ) : null}

        {props.item.ref && props.item.refType && RefIcon ? (
          <a
            aria-label={t('recently.refPreview', {
              label: refLabel ?? '',
              title: props.item.ref.title,
            })}
            className="mt-3 inline-flex max-w-full items-center gap-2 rounded bg-surface-inset px-3 py-2 text-sm text-fg-muted no-underline transition-colors hover:bg-surface-card hover:text-fg"
            href={props.item.ref.url}
            rel="noopener noreferrer"
            target="_blank"
          >
            <RefIcon
              aria-hidden="true"
              className="size-4 shrink-0 text-fg-subtle"
            />
            <span className="shrink-0 text-xs font-medium text-fg-muted">
              {refLabel}
            </span>
            <span className="truncate">{props.item.ref.title}</span>
            <ExternalLink
              aria-hidden="true"
              className="size-3.5 shrink-0 text-fg-subtle"
            />
          </a>
        ) : null}

        <footer className="mt-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-fg-muted">
            <time dateTime={props.item.createdAt}>
              {formatDate(props.item.createdAt)}
            </time>
            {props.item.modifiedAt ? (
              <span>
                {t('recently.editedAt', {
                  time: formatDate(props.item.modifiedAt),
                })}
              </span>
            ) : null}
            <VoteSummary
              down={props.item.down}
              up={props.item.up}
              upPercentage={upPercentage}
            />
            {props.item.commentsIndex ? (
              <span className="inline-flex items-center gap-1">
                <MessageSquare aria-hidden="true" className="size-3.5" />
                {props.item.commentsIndex}
              </span>
            ) : null}
          </div>

          <RowActions actions={props.actions} target={props.item} />
        </footer>
      </div>
    </ListRow>
  )
}
