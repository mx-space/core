import { CloudOff } from 'lucide-react'
import { useMemo } from 'react'

import type { TaskScope } from '~/api/tasks'
import { useI18n } from '~/i18n'
import { PageTabRow } from '~/ui/layout/page-tab-row'
import { TabList } from '~/ui/patterns/TabList'
import { SelectField } from '~/ui/primitives/select'

import type { TaskStatusCategory } from '../constants'
import { scopeOptionKeys, statusCategoryOptionKeys } from '../constants'

const ALL_TAB_KEY = 'all'

type ScopeTabKey = TaskScope | typeof ALL_TAB_KEY

export interface TaskTypeOption {
  label: string
  value: string
}

export function TasksTabRow(props: {
  livePaused: boolean
  onScopeChange: (scope: TaskScope | '') => void
  onStatusChange: (status: TaskStatusCategory | '') => void
  onTypeChange: (type: string) => void
  scope: TaskScope | ''
  status: TaskStatusCategory | ''
  type: string
  typeOptions: TaskTypeOption[] | null
}) {
  const { t } = useI18n()

  const scopeTabs = useMemo(
    () =>
      scopeOptionKeys.map((option) => ({
        key: (option.value || ALL_TAB_KEY) as ScopeTabKey,
        label: t(option.labelKey),
      })),
    [t],
  )

  const statusOptions = useMemo(
    () =>
      statusCategoryOptionKeys.map((option) => ({
        label: t(option.labelKey),
        value: option.value,
      })),
    [t],
  )

  return (
    <PageTabRow
      trailing={
        <>
          {props.livePaused ? (
            <span
              aria-live="polite"
              className="inline-flex shrink-0 items-center text-warning"
              title={t('tasks.task.live_paused')}
            >
              <CloudOff aria-hidden="true" className="size-3.5" />
            </span>
          ) : null}
          {props.typeOptions ? (
            <SelectField
              aria-label={t('tasks.filter.typeAria')}
              onValueChange={props.onTypeChange}
              options={props.typeOptions}
              triggerClassName="w-36"
              value={props.type}
            />
          ) : null}
          <SelectField
            aria-label={t('tasks.filter.statusAria')}
            onValueChange={props.onStatusChange}
            options={statusOptions}
            triggerClassName="w-32"
            value={props.status}
          />
        </>
      }
    >
      <TabList<ScopeTabKey>
        activeKey={props.scope || ALL_TAB_KEY}
        ariaLabel={t('tasks.filter.scopeTabsAria')}
        items={scopeTabs}
        onSelect={(key) => props.onScopeChange(key === ALL_TAB_KEY ? '' : key)}
      />
    </PageTabRow>
  )
}
