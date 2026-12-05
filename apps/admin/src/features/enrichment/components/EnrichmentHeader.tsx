import type { ReactNode } from 'react'

import { useI18n } from '~/i18n'
import type { EnrichmentProviderMeta } from '~/models/enrichment'
import type { HeaderAction } from '~/ui/layout/page-layout'
import { PageHeader } from '~/ui/layout/page-layout'
import { PageTabRow } from '~/ui/layout/page-tab-row'
import { Popover } from '~/ui/overlay/popover'
import { TabList } from '~/ui/patterns/TabList'
import { cn } from '~/utils/cn'

import type { EnrichmentSource } from '../types/enrichment'

export function EnrichmentHeader(props: {
  actions: HeaderAction[]
  count?: number
  onSourceChange: (source: EnrichmentSource) => void
  providers: EnrichmentProviderMeta[] | null
  source: EnrichmentSource
  trailing?: ReactNode
}) {
  const { t } = useI18n()

  const items = [
    { key: 'cache' as const, label: t('enrichment.source.cache') },
    { key: 'screenshots' as const, label: t('enrichment.source.screenshots') },
    { key: 'probe' as const, label: t('enrichment.source.probe') },
  ]

  const actions: HeaderAction[] =
    props.providers && props.providers.length > 0
      ? [
          {
            kind: 'custom',
            node: <ProviderStatus providers={props.providers} />,
          },
          ...props.actions,
        ]
      : props.actions

  return (
    <>
      <PageHeader actions={actions} count={props.count} />
      <PageTabRow trailing={props.trailing}>
        <TabList<EnrichmentSource>
          activeKey={props.source}
          ariaLabel={t('enrichment.source.aria')}
          items={items}
          onSelect={props.onSourceChange}
        />
      </PageTabRow>
    </>
  )
}

function ProviderStatus(props: { providers: EnrichmentProviderMeta[] }) {
  const { t } = useI18n()
  const ready = props.providers.filter((provider) => provider.ready).length
  const total = props.providers.length

  return (
    <Popover>
      <Popover.Trigger
        className={cn(
          'inline-flex h-8 items-center gap-1.5 rounded-sm px-2 text-xs tabular-nums text-fg-muted transition-colors hover:bg-surface-inset hover:text-fg',
          'focus-visible:outline-hidden focus-visible:ring-[3px] focus-visible:ring-accent/15',
        )}
        type="button"
      >
        <span
          aria-hidden="true"
          className={cn(
            'size-1.5 rounded-full',
            ready === total ? 'bg-success' : 'bg-warning',
          )}
        />
        {t('enrichment.providers.summary', { ready, total })}
      </Popover.Trigger>
      <Popover.Content align="end" className="p-1.5" sideOffset={6} width="sm">
        <ProviderList providers={props.providers} />
      </Popover.Content>
    </Popover>
  )
}

export function ProviderList(props: { providers: EnrichmentProviderMeta[] }) {
  const { t } = useI18n()
  return (
    <ul className="flex flex-col">
      {props.providers.map((provider) => (
        <li
          className="flex items-center gap-2 rounded-sm px-2 py-1.5"
          key={provider.name}
        >
          <span
            aria-hidden="true"
            className={cn(
              'size-1.5 shrink-0 rounded-full',
              provider.ready ? 'bg-success' : 'bg-border-strong',
            )}
          />
          <span className="min-w-0 flex-1 truncate text-sm text-fg">
            {provider.displayName}
          </span>
          <span className="shrink-0 text-xs text-fg-subtle">
            {provider.ready
              ? t('enrichment.providers.ready')
              : t('enrichment.providers.notReady')}
          </span>
        </li>
      ))}
    </ul>
  )
}
