import type { ConfigFormField } from '~/api/options'
import { Switch } from '~/ui/primitives/switch'
import { cn } from '~/utils/cn'

import { renderConfigControl } from './renderConfigControl'

export function ConfigFieldEditor(props: {
  field: ConfigFormField
  onAction: (actionId: string) => void
  onChange: (value: unknown) => void
  value: unknown
}) {
  const { field } = props
  const isSwitch = field.ui.component === 'switch'

  return (
    <div
      className={cn(
        'grid gap-2',
        isSwitch && 'grid-cols-[minmax(0,1fr)_auto] items-start gap-x-6',
      )}
    >
      <div className="min-w-0">
        <div className="text-sm text-neutral-800 dark:text-neutral-200">
          {field.title}
          {field.required ? (
            <span className="ml-0.5 text-red-500">*</span>
          ) : null}
        </div>
        {field.description ? (
          <p className="mt-1 text-xs leading-5 text-neutral-500 dark:text-neutral-400">
            {field.description}
          </p>
        ) : null}
      </div>
      <div className={cn('min-w-0', isSwitch && 'pt-0.5')}>
        {isSwitch ? (
          <Switch
            aria-label={field.title}
            checked={Boolean(props.value)}
            onCheckedChange={props.onChange}
          />
        ) : (
          renderConfigControl(props)
        )}
      </div>
    </div>
  )
}
