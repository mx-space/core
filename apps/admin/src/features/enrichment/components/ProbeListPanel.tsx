import { AlertCircle, CheckCircle2 } from 'lucide-react'

import { useI18n } from '~/i18n'
import { ListRow } from '~/ui/list-actions'
import { Scroll } from '~/ui/primitives/scroll'
import { cn } from '~/utils/cn'

import type { ProbeHistoryEntry } from '../types/enrichment'
import { ListEmpty } from './EnrichmentPrimitives'

export function ProbeListPanel(props: {
  history: ProbeHistoryEntry[]
  onSelect: (entry: ProbeHistoryEntry) => void
  selectedId: null | string
}) {
  const { t } = useI18n()
  return (
    <Scroll className="h-full">
      {props.history.length === 0 ? (
        <ListEmpty label={t('enrichment.probe.empty')} />
      ) : (
        props.history.map((entry) => {
          const selected = props.selectedId === entry.id
          return (
            <ListRow
              ariaCurrent={selected}
              className={cn(
                'flex w-full cursor-pointer items-start gap-3 border-b border-border px-4 py-3 text-left transition-colors last:border-b-0',
                selected
                  ? 'bg-surface-inset shadow-[inset_2px_0_0_var(--color-accent)]'
                  : 'hover:bg-surface-inset',
              )}
              dataId={entry.id}
              key={entry.id}
              onSelect={() => props.onSelect(entry)}
              role="option"
              selected={selected}
            >
              {entry.result.error ? (
                <AlertCircle
                  aria-hidden="true"
                  className="mt-0.5 size-4 shrink-0 text-danger"
                />
              ) : (
                <CheckCircle2
                  aria-hidden="true"
                  className="mt-0.5 size-4 shrink-0 text-success"
                />
              )}
              <div className="min-w-0 flex-1">
                <h3 className="truncate text-sm font-medium text-fg">
                  {entry.result.matched?.provider ?? 'unknown'}
                </h3>
                <p className="mt-1 truncate text-xs text-fg-subtle">
                  {entry.url}
                </p>
              </div>
            </ListRow>
          )
        })
      )}
    </Scroll>
  )
}
