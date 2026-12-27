import { Search } from 'lucide-react'
import { useMemo } from 'react'

import type {
  ReaderMembershipStatusFilter,
  ReaderRoleFilter,
  ReaderStats,
} from '~/api/readers'
import { useI18n } from '~/i18n'
import { PageTabRow } from '~/ui/layout/page-tab-row'
import { TabList } from '~/ui/patterns/TabList'
import { SelectField } from '~/ui/primitives/select'

import { MEMBERSHIP_STATUS_FILTERS, ROLE_TABS } from '../constants'

export function ReadersTabRow(props: {
  membershipStatus: 'all' | ReaderMembershipStatusFilter
  onMembershipStatusChange: (
    value: 'all' | ReaderMembershipStatusFilter,
  ) => void
  onRoleChange: (role: ReaderRoleFilter) => void
  onSearchChange: (value: string) => void
  role: ReaderRoleFilter
  search: string
  stats: ReaderStats | undefined
}) {
  const { t } = useI18n()
  const tabs = useMemo(
    () =>
      ROLE_TABS.map((tab) => ({
        count: props.stats?.[tab.value],
        key: tab.value,
        label: t(tab.labelKey),
      })),
    [props.stats, t],
  )

  return (
    <PageTabRow
      trailingClassName="phone:basis-full"
      trailing={
        <>
          <SelectField
            aria-label={t('readers.membership.filter.label')}
            onValueChange={props.onMembershipStatusChange}
            options={MEMBERSHIP_STATUS_FILTERS.map((filter) => ({
              label: t(filter.labelKey),
              value: filter.value,
            }))}
            triggerClassName="h-8 w-36 text-xs"
            value={props.membershipStatus}
          />
          <label className="relative flex h-8 w-48 items-center phone:w-auto phone:flex-1">
            <Search
              aria-hidden="true"
              className="pointer-events-none absolute left-2 size-3.5 text-fg-subtle"
            />
            <input
              aria-label={t('readers.search.placeholder')}
              className="shadow-xs outline-hidden h-8 w-full rounded-sm border border-border bg-surface-card pl-7 pr-2 text-sm text-fg placeholder:text-fg-subtle focus:border-accent focus-visible:ring-[3px] focus-visible:ring-accent/15"
              onChange={(event) => props.onSearchChange(event.target.value)}
              placeholder={t('readers.search.placeholder')}
              type="search"
              value={props.search}
            />
          </label>
        </>
      }
    >
      <div className="flex h-10 min-w-0 flex-1 items-stretch">
        <TabList<ReaderRoleFilter>
          activeKey={props.role}
          ariaLabel={t('readers.role.label')}
          items={tabs}
          onSelect={props.onRoleChange}
        />
      </div>
    </PageTabRow>
  )
}
