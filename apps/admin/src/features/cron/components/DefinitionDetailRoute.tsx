import { useQuery } from '@tanstack/react-query'
import { ListTodo } from 'lucide-react'
import { useParams } from 'react-router'

import { CronTaskType, getCronTaskDefinitions } from '~/api/cron-tasks'
import { useDocumentTitle } from '~/hooks/use-document-title'
import { useI18n } from '~/i18n'
import { Button } from '~/ui/primitives/button'

import { definitionQueryKey, definitionStaleTime } from '../constants'
import { CenteredEmpty } from './CronPrimitives'
import { DefinitionDetail } from './DefinitionDetail'
import { useDefinitionsRouteContext } from './definitions-route-context'

const TYPE_VALUES = new Set<string>(Object.values(CronTaskType))

export function DefinitionDetailRoute() {
  const { t } = useI18n()
  const { id } = useParams<{ id: string }>()
  const ctx = useDefinitionsRouteContext()

  const definitionsQuery = useQuery({
    queryFn: getCronTaskDefinitions,
    queryKey: definitionQueryKey,
    staleTime: definitionStaleTime,
  })

  const decoded = id ? decodeURIComponent(id) : null
  const type =
    decoded && TYPE_VALUES.has(decoded) ? (decoded as CronTaskType) : null

  const definition = type
    ? ((definitionsQuery.data ?? []).find((d) => d.type === type) ?? null)
    : null

  useDocumentTitle(definition?.name ?? type ?? undefined)

  if (!definition) {
    if (definitionsQuery.isLoading) return null
    return (
      <CenteredEmpty
        action={
          <Button onClick={ctx.onBack} type="button" variant="secondary">
            {t('cron.definitions.backToList')}
          </Button>
        }
        icon={ListTodo}
        title={t('cron.definitions.notFound')}
      />
    )
  }

  return (
    <DefinitionDetail
      definition={definition}
      onBack={ctx.onBack}
      onRun={() => ctx.onRun(definition)}
      running={ctx.running}
    />
  )
}

export default DefinitionDetailRoute
