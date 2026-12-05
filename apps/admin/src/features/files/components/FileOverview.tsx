import { FileIcon } from 'lucide-react'

import { useI18n } from '~/i18n'
import { relativeTimeFromNow } from '~/utils/time'

import type { FileRowItem } from '../utils/adapters'
import { isImageByName } from '../utils/isImageMime'
import { FileThumbnail } from './FileThumbnail'

const RECENT_LIMIT = 6

export function FileOverview<TRaw>(props: {
  description?: string
  items: FileRowItem<TRaw>[]
  onOpen: (item: FileRowItem<TRaw>) => void
  total: number
}) {
  const { t } = useI18n()
  const recent = [...props.items]
    .sort((a, b) => (b.createdAt ?? '').localeCompare(a.createdAt ?? ''))
    .slice(0, RECENT_LIMIT)
  const latest = recent[0]?.createdAt

  return (
    <div className="h-full overflow-y-auto">
      <div className="mx-auto max-w-2xl space-y-6 p-6">
        <dl className="grid grid-cols-2 gap-3">
          <OverviewStat label={t('files.overview.total')} value={props.total} />
          <OverviewStat
            label={t('files.overview.latest')}
            value={latest ? relativeTimeFromNow(new Date(latest)) : '—'}
          />
        </dl>
        {props.description ? (
          <p className="text-sm text-fg-muted">{props.description}</p>
        ) : null}
        {recent.length > 0 ? (
          <section className="space-y-2">
            <h3 className="text-xs font-medium text-fg-subtle">
              {t('files.overview.recent')}
            </h3>
            <ul className="divide-y divide-border rounded border border-border">
              {recent.map((item) => (
                <li key={item.id}>
                  <button
                    className="flex w-full items-center gap-3 px-3 py-2 text-left transition-colors hover:bg-surface-inset"
                    onClick={() => props.onOpen(item)}
                    type="button"
                  >
                    <span className="size-8 shrink-0 overflow-hidden rounded border border-border bg-surface-inset">
                      {isImageByName(item.name) ? (
                        <FileThumbnail
                          alt={item.name}
                          className="h-full w-full object-cover"
                          dominantColor={item.palette?.dominant}
                          src={item.url}
                          thumbhash={item.thumbhash}
                        />
                      ) : (
                        <span className="flex h-full w-full items-center justify-center">
                          <FileIcon
                            aria-hidden="true"
                            className="size-4 text-fg-subtle"
                          />
                        </span>
                      )}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm text-fg">
                        {item.primary}
                      </span>
                      {item.secondary ? (
                        <span className="block truncate text-xs text-fg-subtle">
                          {item.secondary}
                        </span>
                      ) : null}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </section>
        ) : null}
      </div>
    </div>
  )
}

function OverviewStat(props: { label: string; value: number | string }) {
  return (
    <div className="rounded border border-border bg-surface-inset px-4 py-3">
      <dt className="text-xs text-fg-subtle">{props.label}</dt>
      <dd className="mt-1 text-lg font-semibold tabular-nums text-fg">
        {props.value}
      </dd>
    </div>
  )
}
