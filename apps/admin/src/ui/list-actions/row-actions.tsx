import { MoreHorizontal } from 'lucide-react'
import { Fragment } from 'react'

import { useI18n } from '~/i18n'
import { DropdownMenu } from '~/ui/overlay/dropdown-menu/dropdown-menu'
import { Button } from '~/ui/primitives/button'
import { cn } from '~/utils/cn'

import { orderRowActions } from './buildMenuItemsFromActions'
import type { ListAction } from './types'

const MAX_INLINE = 2

export function splitRowActions<T>(
  actions: ReadonlyArray<ListAction<T>>,
  target: T,
) {
  const menu = orderRowActions(actions).filter(
    (action) => !action.available || action.available([target]),
  )
  const inline = menu
    .filter((action) => !action.danger && action.icon)
    .slice(0, MAX_INLINE)
  return { inline, menu }
}

export function RowActions<T>(props: {
  actions: ReadonlyArray<ListAction<T>>
  className?: string
  target: T
}) {
  const { t } = useI18n()
  const { inline, menu } = splitRowActions(props.actions, props.target)
  if (menu.length === 0) return null

  return (
    <div
      className={cn('flex shrink-0 items-center gap-0.5', props.className)}
      data-row-actions=""
      onClick={(event) => event.stopPropagation()}
    >
      {inline.map((action) => {
        const Icon = action.icon!
        return (
          <Button
            aria-label={
              typeof action.label === 'string' ? action.label : action.key
            }
            className="opacity-0 transition-opacity group-hover:opacity-100 group-focus-within:opacity-100"
            iconOnly
            key={action.key}
            onClick={() => void action.run([props.target])}
            title={typeof action.label === 'string' ? action.label : undefined}
            type="button"
            variant="ghost"
          >
            <Icon aria-hidden="true" className="size-4" />
          </Button>
        )
      })}
      <DropdownMenu>
        <DropdownMenu.Trigger
          render={
            <Button
              aria-label={t('common.moreActions')}
              iconOnly
              type="button"
              variant="ghost"
            />
          }
        >
          <MoreHorizontal aria-hidden="true" className="size-4" />
        </DropdownMenu.Trigger>
        <DropdownMenu.Content align="end">
          {menu.map((action, index) => {
            const Icon = action.icon
            const firstDanger =
              action.danger && index > 0 && !menu[index - 1].danger
            return (
              <Fragment key={action.key}>
                {firstDanger ? <DropdownMenu.Separator /> : null}
                <DropdownMenu.Item
                  danger={action.danger}
                  onClick={() => void action.run([props.target])}
                >
                  {Icon ? <Icon aria-hidden="true" className="size-4" /> : null}
                  {action.label}
                </DropdownMenu.Item>
              </Fragment>
            )
          })}
        </DropdownMenu.Content>
      </DropdownMenu>
    </div>
  )
}
