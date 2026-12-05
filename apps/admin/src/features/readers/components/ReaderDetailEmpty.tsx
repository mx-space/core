import { UserRoundX } from 'lucide-react'
import { useMemo } from 'react'

import type { ReaderModel, ReaderStats } from '~/api/readers'
import { useI18n } from '~/i18n'
import type { TranslationKey } from '~/i18n/types'
import { EmptyState } from '~/ui/patterns/EmptyState'
import { Button } from '~/ui/primitives/button'
import { relativeTimeFromNow } from '~/utils/time'

const STAT_TILES: ReadonlyArray<{
  key: keyof ReaderStats
  labelKey: TranslationKey
}> = [
  { key: 'all', labelKey: 'readers.tab.all' },
  { key: 'reader', labelKey: 'readers.tab.readers' },
  { key: 'owner', labelKey: 'readers.tab.owners' },
  { key: 'banned', labelKey: 'readers.row.banned' },
]

export function ReadersOverview(props: {
  onOpen: (reader: ReaderModel) => void
  readers: ReaderModel[]
  stats: ReaderStats | undefined
}) {
  const { format, t } = useI18n()
  const recent = useMemo(
    () =>
      props.readers
        .filter((reader) => reader.lastLoginAt)
        .sort((a, b) =>
          (b.lastLoginAt ?? '').localeCompare(a.lastLoginAt ?? ''),
        )
        .slice(0, 5),
    [props.readers],
  )

  return (
    <div
      className="flex h-full min-h-72 items-center justify-center p-6"
      data-testid="readers-overview"
    >
      <div className="w-full max-w-md space-y-5">
        <div className="grid grid-cols-4 gap-2">
          {STAT_TILES.map((tile) => (
            <div
              className="rounded-md border border-border bg-surface-card px-3 py-2.5"
              key={tile.key}
            >
              <div className="text-lg font-semibold tabular-nums text-fg">
                {props.stats ? format.number(props.stats[tile.key]) : '–'}
              </div>
              <div className="text-xs text-fg-subtle">{t(tile.labelKey)}</div>
            </div>
          ))}
        </div>
        {recent.length > 0 ? (
          <section className="space-y-1.5">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-fg-subtle">
              {t('readers.overview.recentLogins')}
            </h3>
            <ul className="divide-y divide-border rounded-md border border-border">
              {recent.map((reader) => (
                <li key={reader.id}>
                  <button
                    className="flex w-full items-center justify-between gap-3 px-3 py-2 text-left text-sm hover:bg-surface-inset"
                    onClick={() => props.onOpen(reader)}
                    type="button"
                  >
                    <span className="min-w-0 truncate text-fg">
                      {reader.name ||
                        reader.username ||
                        reader.handle ||
                        reader.id}
                    </span>
                    <span className="shrink-0 text-xs text-fg-subtle">
                      {relativeTimeFromNow(reader.lastLoginAt as string)}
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

export function ReaderDetailEmpty(props: { onBack?: () => void }) {
  const { t } = useI18n()
  return (
    <div className="flex h-full min-h-72 items-center justify-center px-4">
      <EmptyState
        action={
          props.onBack ? (
            <Button onClick={props.onBack} type="button" variant="subtle">
              {t('readers.detail.backAria')}
            </Button>
          ) : undefined
        }
        icon={UserRoundX}
        title={t('readers.detail.unavailable')}
      />
    </div>
  )
}
