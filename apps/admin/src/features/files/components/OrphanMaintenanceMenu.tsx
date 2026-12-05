import { Loader2, MoreHorizontal, ScanSearch, Trash2 } from 'lucide-react'

import { useI18n } from '~/i18n'
import { DropdownMenu } from '~/ui/overlay/dropdown-menu'

export function OrphanMaintenanceMenu(props: {
  busy: boolean
  cleanupPending: boolean
  onCleanup: () => void
  onReconcile: () => void
  reconcilePending: boolean
}) {
  const { t } = useI18n()
  const running = props.cleanupPending || props.reconcilePending

  return (
    <DropdownMenu>
      <DropdownMenu.Trigger
        aria-label={t('files.orphans.maintenance')}
        className="shadow-xs focus-visible:outline-hidden inline-flex size-8 items-center justify-center rounded-sm border border-border bg-surface-card text-fg transition-colors hover:bg-surface-inset focus-visible:ring-[3px] focus-visible:ring-accent/15 data-[popup-open]:bg-surface-inset"
        title={t('files.orphans.maintenance')}
        type="button"
      >
        {running ? (
          <Loader2 aria-hidden="true" className="size-3.5 animate-spin" />
        ) : (
          <MoreHorizontal aria-hidden="true" className="size-3.5" />
        )}
      </DropdownMenu.Trigger>
      <DropdownMenu.Content align="end" className="w-56">
        <DropdownMenu.Item disabled={props.busy} onClick={props.onReconcile}>
          {props.reconcilePending ? (
            <Loader2 aria-hidden="true" className="size-4 animate-spin" />
          ) : (
            <ScanSearch aria-hidden="true" className="size-4" />
          )}
          <span>{t('files.orphans.reconcile')}</span>
        </DropdownMenu.Item>
        <DropdownMenu.Separator />
        <DropdownMenu.Item
          danger
          disabled={props.busy}
          onClick={props.onCleanup}
        >
          {props.cleanupPending ? (
            <Loader2 aria-hidden="true" className="size-4 animate-spin" />
          ) : (
            <Trash2 aria-hidden="true" className="size-4" />
          )}
          <span>{t('files.orphans.cleanup')}</span>
        </DropdownMenu.Item>
      </DropdownMenu.Content>
    </DropdownMenu>
  )
}
