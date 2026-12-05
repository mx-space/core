import type { Users } from 'lucide-react'

export function StatCard(props: {
  icon: typeof Users
  label: string
  tone?: 'default' | 'success' | 'warning'
  value: number | string
}) {
  const Icon = props.icon
  const tone = props.tone ?? 'default'
  const toneClasses = {
    default: 'text-fg-subtle',
    success: 'text-success',
    warning: 'text-warning',
  }

  return (
    <div className="flex items-center gap-4 rounded border border-border bg-surface-card p-4">
      <div className={toneClasses[tone]}>
        <Icon aria-hidden="true" className="size-7" />
      </div>
      <div className="min-w-0 flex-1">
        <div className="text-2xl font-semibold tabular-nums text-fg">
          {typeof props.value === 'number'
            ? Intl.NumberFormat('zh-CN').format(props.value)
            : props.value}
        </div>
        <div className="text-xs text-fg-subtle">{props.label}</div>
      </div>
    </div>
  )
}
