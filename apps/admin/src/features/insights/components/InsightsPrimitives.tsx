import type { LucideIcon } from 'lucide-react'

import { useI18n } from '~/i18n'
import { cn } from '~/utils/cn'

import { formatNumber } from '../utils/insights'

export function EmptyDashboardBlock() {
  const { t } = useI18n()
  return (
    <div className="flex min-h-32 items-center justify-center text-sm text-fg-muted">
      {t('insights.empty')}
    </div>
  )
}

export function StatCell(props: {
  icon: LucideIcon
  label: string
  onClick?: () => void
  value: number | string
}) {
  const Icon = props.icon

  return (
    <button
      className={cn(
        'bg-surface-card p-4 text-left',
        props.onClick && 'transition-colors hover:bg-surface-inset',
      )}
      disabled={!props.onClick}
      onClick={props.onClick}
      type="button"
    >
      <Icon className="mb-3 size-4 text-fg-subtle" />
      <div className="text-xs text-fg-muted">{props.label}</div>
      <div className="mt-1 text-lg font-medium tabular-nums text-fg">
        {formatNumber(props.value)}
      </div>
    </button>
  )
}
