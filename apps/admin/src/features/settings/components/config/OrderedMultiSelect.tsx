import { Checkbox } from '~/ui/primitives/checkbox'

import { toggleOrderedValue } from '../../utils/ordered-multi-select'

export function OrderedMultiSelect(props: {
  'aria-label'?: string
  onChange: (value: string[]) => void
  options: Array<{ label: string; value: number | string }>
  value: string[]
}) {
  return (
    <div
      aria-label={props['aria-label']}
      className="flex flex-wrap gap-x-5 gap-y-2"
      role="group"
    >
      {props.options.map((option) => {
        const value = String(option.value)
        const order = props.value.indexOf(value)
        return (
          <Checkbox
            checked={order !== -1}
            key={value}
            label={
              <span className="inline-flex items-center gap-1.5">
                {option.label}
                {order === -1 ? null : (
                  <span className="text-xs tabular-nums text-fg-muted">
                    #{order + 1}
                  </span>
                )}
              </span>
            }
            onCheckedChange={(checked) =>
              props.onChange(toggleOrderedValue(props.value, value, checked))
            }
          />
        )
      })}
    </div>
  )
}
