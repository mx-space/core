import { HardDrive, Lock } from 'lucide-react'

import type { BackupFile } from '~/api/backups'
import { useI18n } from '~/i18n'
import type { ListAction } from '~/ui/list-actions'
import {
  buildMenuItemsFromActions,
  ListRow,
  RowActions,
} from '~/ui/list-actions'
import { Checkbox } from '~/ui/primitives/checkbox'
import { cn } from '~/utils/cn'

import { formatBackupDate } from '../utils/backup-file'

export function BackupListItem(props: {
  actions: ListAction<BackupFile>[]
  checked: boolean
  item: BackupFile
  onSelect: () => void
  onToggleCheck: (filename: string, checked: boolean) => void
  selected: boolean
}) {
  const { t } = useI18n()
  return (
    <ListRow
      ariaCurrent={props.selected}
      className={cn(
        'group flex cursor-pointer items-center gap-3 border-b border-border px-4 py-2.5 transition-colors last:border-b-0',
        props.selected
          ? 'bg-surface-inset shadow-[inset_2px_0_0_var(--color-accent)]'
          : 'hover:bg-surface-inset data-popup-open:bg-surface-inset',
      )}
      dataId={props.item.filename}
      leading={
        <Checkbox
          aria-label={t('backup.list.itemAria')}
          checked={props.checked}
          className="shrink-0"
          onCheckedChange={(checked) =>
            props.onToggleCheck(props.item.filename, checked)
          }
        />
      }
      menuItems={() => buildMenuItemsFromActions(props.actions, props.item)}
      onSelect={props.onSelect}
      selected={props.selected}
    >
      <div className="flex size-8 shrink-0 items-center justify-center rounded bg-surface-inset text-fg-muted">
        <HardDrive aria-hidden="true" className="size-4" />
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex min-w-0 items-center gap-1.5">
          <span className="truncate text-sm font-medium text-fg">
            {formatBackupDate(props.item.filename)}
          </span>
          {props.item.encrypted ? (
            <Lock
              aria-label={t('backup.overview.encrypted')}
              className="size-3 shrink-0 text-fg-subtle"
            />
          ) : null}
        </div>
        <div className="mt-0.5 text-xs text-fg-subtle">{props.item.size}</div>
      </div>
      <RowActions actions={props.actions} target={props.item} />
    </ListRow>
  )
}
