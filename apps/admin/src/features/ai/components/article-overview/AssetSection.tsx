import { ExternalLink, RotateCw, Trash2 } from 'lucide-react'
import { useMemo } from 'react'
import { useNavigate } from 'react-router'

import type { AiOverviewCapability } from '~/api/ai-overview'
import { useI18n } from '~/i18n'
import type { ListAction } from '~/ui/list-actions'
import { buildMenuItemsFromActions, RowActions } from '~/ui/list-actions'
import { ContextMenuTrigger } from '~/ui/overlay/context-menu'
import { cn } from '~/utils/cn'

import type { AssetRow } from './asset-rows'
import { CAPABILITY_META } from './capability-meta'

const ROUTE_SEGMENT: Record<AiOverviewCapability, string> = {
  summary: 'summary',
  insights: 'insights',
  translation: 'translation',
  tts: 'tts',
}

interface AssetSectionProps {
  refId: string
  rows: AssetRow[]
  highlightId: string | null
  registerRow: (id: string, node: HTMLLIElement | null) => void
  onRegenerate: (row: AssetRow) => void
  onDelete: (row: AssetRow) => void
}

export function AssetSection(props: AssetSectionProps) {
  const { t } = useI18n()
  const navigate = useNavigate()
  const { onDelete, onRegenerate, refId } = props

  const actions = useMemo<ListAction<AssetRow>[]>(
    () => [
      {
        icon: ExternalLink,
        key: 'open',
        label: t('ai.overview.action.open'),
        run: ([row]) => {
          if (row) navigate(`/ai/${ROUTE_SEGMENT[row.capability]}/${refId}`)
        },
      },
      {
        icon: RotateCw,
        key: 'regenerate',
        label: t('ai.overview.action.regenerate'),
        run: ([row]) => {
          if (row) onRegenerate(row)
        },
      },
      {
        danger: true,
        icon: Trash2,
        key: 'delete',
        label: t('ai.overview.action.delete'),
        run: ([row]) => {
          if (row) onDelete(row)
        },
      },
    ],
    [navigate, onDelete, onRegenerate, refId, t],
  )

  if (!props.rows.length) {
    return (
      <p className="px-3 py-6 text-center text-xs text-fg-muted">
        {t('ai.overview.assetsEmptyDescription')}
      </p>
    )
  }

  return (
    <ul className="divide-y divide-border/60">
      {props.rows.map((row) => {
        const meta = CAPABILITY_META[row.capability]
        const CapabilityIcon = meta.icon
        return (
          <ContextMenuTrigger
            items={() => buildMenuItemsFromActions(actions, row)}
            key={row.id}
          >
            <li
              className={cn(
                'group flex items-center gap-2 px-3 py-2 transition-colors hover:bg-surface-inset data-popup-open:bg-surface-inset',
                props.highlightId === row.id && 'bg-accent-soft',
              )}
              ref={(node) => props.registerRow(row.id, node)}
            >
              <span
                className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-surface-inset px-2 py-0.5 text-xs text-fg-muted"
                title={t(meta.labelKey)}
              >
                <CapabilityIcon aria-hidden="true" className="size-3" />
                {t(meta.labelKey)}
              </span>
              <span className="shrink-0 rounded-full bg-surface-inset px-2 py-0.5 text-xs text-fg-muted">
                {row.lang}
              </span>
              <span className="min-w-0 flex-1 truncate text-xs text-fg-muted">
                {row.preview}
              </span>
              {row.stale ? (
                <span className="shrink-0 rounded-full bg-warning-soft px-2 py-0.5 text-xs text-warning">
                  {t('ai.overview.asset.stale')}
                </span>
              ) : null}
              {row.metrics?.costTotalUsd ? (
                <span className="shrink-0 tabular-nums text-xs text-fg-subtle">
                  ${row.metrics.costTotalUsd.toFixed(4)}
                </span>
              ) : null}
              <RowActions actions={actions} target={row} />
            </li>
          </ContextMenuTrigger>
        )
      })}
    </ul>
  )
}
