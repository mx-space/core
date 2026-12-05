import { useQuery } from '@tanstack/react-query'
import { ListTodo, Play, RefreshCw } from 'lucide-react'
import { useCallback, useMemo } from 'react'
import type { NavigateOptions } from 'react-router'
import { useNavigate, useParams } from 'react-router'

import type { CronTaskDefinition, CronTaskType } from '~/api/cron-tasks'
import { getCronTaskDefinitions } from '~/api/cron-tasks'
import { useI18n } from '~/i18n'
import { confirmDialog } from '~/ui/feedback/confirm'
import { FocusScope } from '~/ui/focus-scope'
import { MasterDetailShell } from '~/ui/layout/master-detail-shell'
import { PageHeader } from '~/ui/layout/page-layout'
import type { ListAction } from '~/ui/list-actions'
import { useListKeyboard } from '~/ui/list-actions'
import { Button } from '~/ui/primitives/button'
import { Scroll } from '~/ui/primitives/scroll'

import { definitionQueryKey, definitionStaleTime } from '../constants'
import { useCronMutations } from '../hooks/useCronMutations'
import { CenteredEmpty, DefinitionSkeleton } from './CronPrimitives'
import { CronOverview } from './CronOverview'
import { DefinitionListRow } from './DefinitionListRow'
import { DefinitionsRouteContext } from './definitions-route-context'

const FOCUS_SCOPE_ID = 'cron-definitions'
const DEFINITIONS_BASE_PATH = '/maintenance/cron'

export function DefinitionsRouteViewContent() {
  const { t } = useI18n()
  const navigate = useNavigate()
  const params = useParams<{ id?: string }>()
  const decodedId = params.id ? decodeURIComponent(params.id) : null
  const { refreshAll, run } = useCronMutations()

  const definitionsQuery = useQuery({
    queryFn: getCronTaskDefinitions,
    queryKey: definitionQueryKey,
    staleTime: definitionStaleTime,
  })

  const definitions = definitionsQuery.data ?? []
  const selectedType = (decodedId as CronTaskType | null) ?? null

  const closeDetail = useCallback(() => {
    navigate(DEFINITIONS_BASE_PATH)
  }, [navigate])

  const openDefinition = useCallback(
    (type: CronTaskType, options?: NavigateOptions) => {
      navigate(`${DEFINITIONS_BASE_PATH}/${encodeURIComponent(type)}`, options)
    },
    [navigate],
  )

  useListKeyboard({
    actions: [],
    getId: (definition) => definition.type,
    items: definitions,
    onItemFocus: (id) => {
      openDefinition(id as CronTaskType, { replace: true })
    },
    resetOn: [],
    scopeId: FOCUS_SCOPE_ID,
  })

  const runMutate = run.mutate
  const requestRun = useCallback(
    async (definition: CronTaskDefinition) => {
      const ok = await confirmDialog({
        description: t('cron.definitions.confirmRun'),
        title: t('cron.definitions.run'),
      })
      if (ok) runMutate(definition.type)
    },
    [runMutate, t],
  )

  const actions = useMemo<ListAction<CronTaskDefinition>[]>(
    () => [
      {
        icon: Play,
        key: 'run',
        label: t('cron.definitions.run'),
        run: ([definition]) => requestRun(definition),
      },
      {
        icon: ListTodo,
        key: 'view-runs',
        label: t('cron.definitions.viewRuns'),
        run: ([definition]) =>
          navigate(
            `/tasks?scope=cron&type=${encodeURIComponent(definition.type)}`,
          ),
      },
    ],
    [navigate, requestRun, t],
  )

  const routeContextValue = useMemo(
    () => ({
      actions,
      onBack: closeDetail,
      onRun: (definition: CronTaskDefinition) => void requestRun(definition),
      running: run.isPending,
    }),
    [actions, closeDetail, requestRun, run.isPending],
  )

  const isEmpty = !definitionsQuery.isLoading && definitions.length === 0

  return (
    <DefinitionsRouteContext.Provider value={routeContextValue}>
      <MasterDetailShell
        detailScopeId={`${FOCUS_SCOPE_ID}-detail`}
        empty={
          isEmpty ? (
            <CenteredEmpty
              action={
                <Button
                  onClick={() => void refreshAll()}
                  type="button"
                  variant="secondary"
                >
                  {t('common.refresh')}
                </Button>
              }
              icon={ListTodo}
              title={t('cron.definitions.empty')}
            />
          ) : null
        }
        emptyDetail={
          <CronOverview
            definitions={definitions}
            onOpen={(definition) => openDefinition(definition.type)}
          />
        }
        header={
          <PageHeader
            actions={[
              {
                disabled: definitionsQuery.isFetching,
                icon: RefreshCw,
                iconOnly: true,
                kind: 'button',
                label: t('common.refresh'),
                onClick: () => void refreshAll(),
              },
            ]}
            count={definitions.length}
          />
        }
        onDismiss={closeDetail}
        list={
          <FocusScope
            className="outline-hidden flex h-full min-h-0 flex-col"
            id={FOCUS_SCOPE_ID}
          >
            <Scroll className="flex-1">
              {definitionsQuery.isLoading && definitions.length === 0 ? (
                <DefinitionSkeleton />
              ) : (
                definitions.map((definition) => (
                  <DefinitionListRow
                    actions={actions}
                    definition={definition}
                    key={definition.type}
                    onSelect={() => openDefinition(definition.type)}
                    selected={selectedType === definition.type}
                  />
                ))
              )}
            </Scroll>
          </FocusScope>
        }
      />
    </DefinitionsRouteContext.Provider>
  )
}
