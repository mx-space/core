import { MoreHorizontal } from 'lucide-react'

import { useI18n } from '~/i18n'
import type { ListAction } from '~/ui/list-actions'
import { splitRowActions } from '~/ui/list-actions'
import type { ContextMenuItem } from '~/ui/overlay/context-menu'
import { renderContextMenuItems } from '~/ui/overlay/context-menu/renderItems'
import { DropdownMenu } from '~/ui/overlay/dropdown-menu'
import { Button } from '~/ui/primitives/button'

type MenuItemsSource = ContextMenuItem[] | (() => ContextMenuItem[])

function RowMenuItems(props: { items: MenuItemsSource }) {
  const items = typeof props.items === 'function' ? props.items() : props.items
  return <>{renderContextMenuItems(items)}</>
}

export function ContentRowActions<T>(props: {
  actions: ReadonlyArray<ListAction<T>>
  menuItems: MenuItemsSource
  target: T
}) {
  const { t } = useI18n()
  const { inline } = splitRowActions(props.actions, props.target)

  return (
    <div
      className="flex shrink-0 items-center gap-0.5"
      data-row-actions=""
      onClick={(event) => event.stopPropagation()}
    >
      {inline.map((action) => {
        const Icon = action.icon!
        const label =
          typeof action.label === 'string' ? action.label : undefined
        return (
          <Button
            aria-label={label ?? action.key}
            className="opacity-0 transition-opacity group-hover:opacity-100 group-focus-within:opacity-100"
            iconOnly
            key={action.key}
            onClick={() => void action.run([props.target])}
            title={label}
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
          <RowMenuItems items={props.menuItems} />
        </DropdownMenu.Content>
      </DropdownMenu>
    </div>
  )
}
