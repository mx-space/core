import { Plus, RefreshCw, Search, Sparkles } from 'lucide-react'

import { formatBytes } from '~/features/files/utils/format'
import { useI18n } from '~/i18n'
import { PageHeader } from '~/ui/layout/page-layout'
import { PageTabRow } from '~/ui/layout/page-tab-row'
import { TabList } from '~/ui/patterns/TabList'
import { TextInput } from '~/ui/primitives/text-field'

import type { ComponentUsageReport } from '../utils/component-usage'

export const USAGE_FILTERS = ['all', 'used', 'draftOnly', 'unused'] as const
export type UsageFilter = (typeof USAGE_FILTERS)[number]

export function DynamicComponentsHeader(props: {
  counts: Record<UsageFilter, number>
  filter: UsageFilter
  onCleanup: () => void
  onCreate: () => void
  onFilterChange: (filter: UsageFilter) => void
  onRefresh: () => void
  onSearchChange: (value: string) => void
  refreshing: boolean
  report: ComponentUsageReport | undefined
  search: string
  showTabRow: boolean
  total: number
}) {
  const { t } = useI18n()

  return (
    <>
      <PageHeader
        actions={[
          {
            kind: 'button',
            icon: RefreshCw,
            label: t('dynamicComponents.refreshAria'),
            onClick: props.onRefresh,
            disabled: props.refreshing,
            iconOnly: true,
          },
          {
            kind: 'button',
            icon: Sparkles,
            label: t('dynamicComponents.cleanup.open', {
              size: formatBytes(props.report?.reclaimableBytes ?? 0),
            }),
            onClick: props.onCleanup,
            disabled: !props.report,
            iconOnly: true,
          },
          {
            kind: 'button',
            icon: Plus,
            label: t('dynamicComponents.create'),
            onClick: props.onCreate,
            primary: true,
          },
        ]}
        count={props.total}
      />
      {props.showTabRow ? (
        <PageTabRow
          trailing={
            <div className="relative w-48 shrink-0">
              <Search
                aria-hidden="true"
                className="pointer-events-none absolute top-1/2 left-2.5 z-10 size-3.5 -translate-y-1/2 text-fg-subtle"
              />
              <TextInput
                aria-label={t('dynamicComponents.searchPlaceholder')}
                controlClassName="h-8 pl-8"
                onChange={props.onSearchChange}
                placeholder={t('dynamicComponents.searchPlaceholder')}
                type="search"
                value={props.search}
              />
            </div>
          }
        >
          <TabList<UsageFilter>
            activeKey={props.filter}
            ariaLabel={t('dynamicComponents.usage.filterAria')}
            items={USAGE_FILTERS.map((value) => ({
              count: props.counts[value],
              key: value,
              label: t(`dynamicComponents.usage.filter.${value}`),
            }))}
            onSelect={props.onFilterChange}
          />
        </PageTabRow>
      ) : null}
    </>
  )
}
