import { useNavigate } from 'react-router'

import { TabList } from '~/ui/patterns/TabList'

export interface RouteTab<K extends string> {
  key: K
  label: string
  to: string
}

export function RouteTabs<K extends string>(props: {
  activeKey: K
  ariaLabel?: string
  items: ReadonlyArray<RouteTab<K>>
}) {
  const navigate = useNavigate()
  return (
    <TabList
      activeKey={props.activeKey}
      ariaLabel={props.ariaLabel}
      className="flex-none"
      items={props.items}
      onSelect={(key) => {
        if (key === props.activeKey) return
        const target = props.items.find((item) => item.key === key)
        if (target) navigate(target.to)
      }}
    />
  )
}
