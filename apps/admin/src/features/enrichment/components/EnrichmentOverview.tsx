import { DatabaseZap } from 'lucide-react'

import { useI18n } from '~/i18n'
import type { EnrichmentProviderMeta } from '~/models/enrichment'
import { EmptyState } from '~/ui/patterns/EmptyState'
import { Button } from '~/ui/primitives/button'
import { Scroll } from '~/ui/primitives/scroll'

import { ProviderList } from './EnrichmentHeader'

export interface EnrichmentOverviewItem {
  id: string
  subtitle: string
  title: string
}

export function EnrichmentOverview(props: {
  items: EnrichmentOverviewItem[]
  onOpen: (id: string) => void
  providers: EnrichmentProviderMeta[] | null
  quota: null | string
  sentence: string
}) {
  const { t } = useI18n()
  return (
    <Scroll className="h-full" innerClassName="mx-auto max-w-lg px-6 py-10">
      <div className="flex items-center gap-3">
        <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-surface-inset">
          <DatabaseZap aria-hidden="true" className="size-4 text-fg-muted" />
        </span>
        <div className="min-w-0">
          <p className="text-sm font-medium text-fg">{props.sentence}</p>
          {props.quota ? (
            <p className="mt-0.5 text-xs tabular-nums text-fg-muted">
              {props.quota}
            </p>
          ) : null}
        </div>
      </div>

      {props.providers && props.providers.length > 0 ? (
        <section className="mt-8">
          <h3 className="mb-2 text-xs font-medium text-fg-subtle">
            {t('enrichment.overview.providers')}
          </h3>
          <div className="rounded-sm border border-border p-1">
            <ProviderList providers={props.providers} />
          </div>
        </section>
      ) : null}

      {props.items.length > 0 ? (
        <section className="mt-8">
          <h3 className="mb-2 text-xs font-medium text-fg-subtle">
            {t('enrichment.overview.recent')}
          </h3>
          <ul className="divide-y divide-border rounded-sm border border-border">
            {props.items.map((item) => (
              <li key={item.id}>
                <button
                  className="flex w-full flex-col items-start px-3 py-2 text-left transition-colors hover:bg-surface-inset focus-visible:outline-hidden focus-visible:ring-[3px] focus-visible:ring-accent/15"
                  onClick={() => props.onOpen(item.id)}
                  type="button"
                >
                  <span className="w-full truncate text-sm text-fg">
                    {item.title}
                  </span>
                  <span className="w-full truncate text-xs text-fg-subtle">
                    {item.subtitle}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </Scroll>
  )
}

export function EnrichmentCenteredEmpty(props: {
  actionLabel: string
  onAction: () => void
  title: string
}) {
  return (
    <div className="flex h-full min-h-72 items-center justify-center px-6">
      <EmptyState
        action={
          <Button onClick={props.onAction} type="button" variant="secondary">
            {props.actionLabel}
          </Button>
        }
        icon={DatabaseZap}
        title={props.title}
      />
    </div>
  )
}
