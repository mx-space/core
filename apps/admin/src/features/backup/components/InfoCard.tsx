import type { HardDrive } from 'lucide-react'

export function InfoCard(props: {
  icon: typeof HardDrive
  label: string
  value: string
}) {
  const Icon = props.icon

  return (
    <div className="rounded border border-border p-4">
      <div className="mb-2 flex items-center gap-2 text-fg-subtle">
        <Icon aria-hidden="true" className="size-4" />
        <span className="text-xs">{props.label}</span>
      </div>
      <div className="truncate text-lg font-semibold tabular-nums text-fg">
        {props.value}
      </div>
    </div>
  )
}
