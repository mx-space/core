import { Sparkles } from 'lucide-react'

import { formatBytes } from '~/features/files/utils/format'
import { useI18n } from '~/i18n'
import type { TranslationKey } from '~/i18n/types'
import { Button } from '~/ui/primitives/button'
import { Scroll } from '~/ui/primitives/scroll'
import { cn } from '~/utils/cn'

import type { DynamicComponentItem } from '../types/dynamic-components'
import type {
  ComponentUsageReport,
  ComponentUsageStatus,
} from '../utils/component-usage'

const STATUS_ORDER: ComponentUsageStatus[] = [
  'used',
  'draftOnly',
  'otherOnly',
  'historyOnly',
  'unused',
]

const STATUS_LABEL: Record<ComponentUsageStatus, TranslationKey> = {
  draftOnly: 'dynamicComponents.usage.status.draftOnly',
  historyOnly: 'dynamicComponents.usage.status.historyOnly',
  otherOnly: 'dynamicComponents.usage.status.otherOnly',
  unused: 'dynamicComponents.usage.status.unused',
  used: 'dynamicComponents.usage.filter.used',
}

const STATUS_BAR: Record<ComponentUsageStatus, string> = {
  draftOnly: 'bg-warning',
  historyOnly: 'bg-border-strong',
  otherOnly: 'bg-info',
  unused: 'bg-border',
  used: 'bg-success',
}

const LARGEST_LIMIT = 5

export function DynamicComponentsOverview(props: {
  items: DynamicComponentItem[]
  onCleanup: () => void
  onOpen: (item: DynamicComponentItem) => void
  report: ComponentUsageReport | undefined
  usageState: 'error' | 'loading' | 'ready'
}) {
  const { t } = useI18n()
  const report = props.usageState === 'ready' ? props.report : undefined

  if (!report) {
    return (
      <div className="flex h-full items-center justify-center bg-surface-card px-4 text-sm text-fg-subtle">
        {props.usageState === 'loading'
          ? t('dynamicComponents.usage.loading')
          : t('dynamicComponents.usage.failed')}
      </div>
    )
  }

  const files = report.entries.reduce(
    (sum, entry) => sum + entry.versions.length,
    0,
  )
  const totalBytes = report.entries.reduce((sum, entry) => sum + entry.bytes, 0)
  const statusCounts = new Map<ComponentUsageStatus, number>()
  for (const entry of report.entries)
    statusCounts.set(entry.status, (statusCounts.get(entry.status) ?? 0) + 1)
  const itemById = new Map(props.items.map((item) => [item.id, item]))
  const largest = report.entries
    .filter((entry) => itemById.has(entry.entryId))
    .toSorted((a, b) => b.bytes - a.bytes)
    .slice(0, LARGEST_LIMIT)
  const total = Math.max(report.entries.length, 1)

  return (
    <Scroll className="h-full bg-surface-card">
      <div className="mx-auto flex max-w-2xl flex-col gap-8 p-6">
        <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-lg border border-border bg-border sm:grid-cols-4">
          <Stat
            label={t('dynamicComponents.overview.components')}
            value={report.entries.length}
          />
          <Stat label={t('dynamicComponents.overview.files')} value={files} />
          <Stat
            label={t('dynamicComponents.overview.size')}
            value={formatBytes(totalBytes)}
          />
          <Stat
            label={t('dynamicComponents.overview.reclaimable')}
            value={formatBytes(report.reclaimableBytes)}
          />
        </dl>

        <section className="flex flex-col gap-3">
          <h3 className="text-sm font-semibold text-fg">
            {t('dynamicComponents.overview.status')}
          </h3>
          <ul className="flex flex-col gap-2">
            {STATUS_ORDER.filter((status) => statusCounts.get(status)).map(
              (status) => {
                const count = statusCounts.get(status) ?? 0
                return (
                  <li
                    className="grid grid-cols-[8rem_minmax(0,1fr)_2.5rem] items-center gap-3 text-sm"
                    key={status}
                  >
                    <span className="truncate text-fg-muted">
                      {t(STATUS_LABEL[status])}
                    </span>
                    <span className="h-1.5 overflow-hidden rounded-full bg-surface-inset">
                      <span
                        className={cn('block h-full', STATUS_BAR[status])}
                        style={{ width: `${(count / total) * 100}%` }}
                      />
                    </span>
                    <span className="text-right tabular-nums text-fg">
                      {count}
                    </span>
                  </li>
                )
              },
            )}
          </ul>
        </section>

        {largest.length > 0 ? (
          <section className="flex flex-col gap-3">
            <h3 className="text-sm font-semibold text-fg">
              {t('dynamicComponents.overview.largest')}
            </h3>
            <ul className="flex flex-col divide-y divide-border rounded-lg border border-border">
              {largest.map((entry) => {
                const item = itemById.get(entry.entryId)!
                return (
                  <li key={entry.entryId}>
                    <button
                      className="flex h-9 w-full items-center justify-between gap-3 px-3 text-left text-sm transition-colors hover:bg-surface-inset"
                      onClick={() => props.onOpen(item)}
                      type="button"
                    >
                      <span className="truncate text-fg">{item.name}</span>
                      <span className="shrink-0 text-xs tabular-nums text-fg-subtle">
                        {formatBytes(entry.bytes)}
                      </span>
                    </button>
                  </li>
                )
              })}
            </ul>
          </section>
        ) : null}

        {report.reclaimableBytes > 0 ? (
          <div>
            <Button onClick={props.onCleanup} type="button" variant="secondary">
              <Sparkles aria-hidden="true" className="size-4" />
              {t('dynamicComponents.cleanup.open', {
                size: formatBytes(report.reclaimableBytes),
              })}
            </Button>
          </div>
        ) : null}
      </div>
    </Scroll>
  )
}

function Stat(props: { label: string; value: number | string }) {
  return (
    <div className="flex flex-col gap-1 bg-surface-card px-4 py-3">
      <dt className="text-xs text-fg-subtle">{props.label}</dt>
      <dd className="text-base font-semibold tabular-nums text-fg">
        {props.value}
      </dd>
    </div>
  )
}
