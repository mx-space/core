import { HardDrive, Lock } from 'lucide-react'

import type { BackupFile } from '~/api/backups'
import { useI18n } from '~/i18n'
import { Scroll } from '~/ui/primitives/scroll'

import { formatBackupDate } from '../utils/backup-file'
import { InfoCard } from './InfoCard'

const RECENT_LIMIT = 5

export function BackupOverview(props: {
  backups: BackupFile[]
  onOpen: (filename: string) => void
}) {
  const { t } = useI18n()
  const latest = props.backups[0]
  const encryptedCount = props.backups.filter((item) => item.encrypted).length

  return (
    <Scroll className="h-full" innerClassName="p-6">
      <div className="mx-auto max-w-3xl space-y-6">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <InfoCard
            icon={HardDrive}
            label={t('backup.overview.total')}
            value={String(props.backups.length)}
          />
          <InfoCard
            icon={Lock}
            label={t('backup.overview.encrypted')}
            value={String(encryptedCount)}
          />
          <InfoCard
            icon={HardDrive}
            label={t('backup.overview.latest')}
            value={latest ? formatBackupDate(latest.filename) : '-'}
          />
        </div>

        <section>
          <h3 className="mb-2 text-sm font-medium text-fg-muted">
            {t('backup.overview.recent')}
          </h3>
          <ul className="divide-y divide-border rounded border border-border">
            {props.backups.slice(0, RECENT_LIMIT).map((item) => (
              <li key={item.filename}>
                <button
                  className="flex w-full items-center justify-between gap-3 px-4 py-2.5 text-left text-sm transition-colors hover:bg-surface-inset"
                  onClick={() => props.onOpen(item.filename)}
                  type="button"
                >
                  <span className="truncate text-fg">
                    {formatBackupDate(item.filename)}
                  </span>
                  <span className="shrink-0 text-xs tabular-nums text-fg-subtle">
                    {item.size}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </Scroll>
  )
}
