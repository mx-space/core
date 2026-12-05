import { useQuery } from '@tanstack/react-query'
import { useMemo } from 'react'

import { getCronTaskDefinitions } from '~/api/cron-tasks'
import type { TaskScope } from '~/api/tasks'
import { useI18n } from '~/i18n'
import { adminQueryKeys } from '~/query/keys'

import type { TaskTypeOption } from '../components/TasksTabRow'
import { typeOptionKeys } from '../constants'

export function useTaskTypeOptions(scope: TaskScope | '') {
  const { t } = useI18n()
  const cronDefinitionsQuery = useQuery({
    enabled: scope === 'cron',
    queryFn: getCronTaskDefinitions,
    queryKey: adminQueryKeys.cron.definitions(),
    staleTime: 5 * 60 * 1000,
  })

  return useMemo<TaskTypeOption[] | null>(() => {
    if (scope === 'ai') {
      return typeOptionKeys.map((option) => ({
        label: t(option.labelKey),
        value: option.value,
      }))
    }
    if (scope === 'cron') {
      const definitions = cronDefinitionsQuery.data ?? []
      if (definitions.length === 0) return null
      return [
        { label: t('tasks.filter.allType'), value: '' },
        ...definitions.map((definition) => ({
          label: definition.name,
          value: definition.type,
        })),
      ]
    }
    return null
  }, [cronDefinitionsQuery.data, scope, t])
}
