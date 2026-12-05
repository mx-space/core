import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Pencil, Trash2 } from 'lucide-react'
import { useCallback, useMemo } from 'react'
import type { NavigateOptions } from 'react-router'
import { useNavigate, useParams, useSearchParams } from 'react-router'
import { toast } from 'sonner'

import { deleteDynamicComponentEntry } from '~/api/dynamic-components'
import { useUrlListState } from '~/features/_shared/hooks/use-url-list-state'
import { useI18n } from '~/i18n'
import { adminQueryKeys } from '~/query/keys'
import { confirmDialog } from '~/ui/feedback/confirm'
import { FocusScope } from '~/ui/focus-scope'
import { MasterDetailShell } from '~/ui/layout/master-detail-shell'
import type { ListAction } from '~/ui/list-actions'
import { useListKeyboard } from '~/ui/list-actions'
import { Scroll } from '~/ui/primitives/scroll'

import { useComponentUsage } from '../hooks/use-component-usage'
import {
  useApplyDynamicCatalog,
  useDynamicCatalog,
} from '../hooks/use-dynamic-catalog'
import type { DynamicComponentItem } from '../types/dynamic-components'
import type { ComponentCleanupCandidate } from '../utils/component-usage'
import {
  openComponentCleanupDialog,
  useRunComponentCleanup,
} from './ComponentCleanupDialog'
import { DynamicComponentsRouteContext } from './dynamic-components-route-context'
import { presentDynamicComponentEditor } from './DynamicComponentEditorModal'
import { DynamicComponentList } from './DynamicComponentList'
import type { UsageFilter } from './DynamicComponentsHeader'
import {
  DynamicComponentsHeader,
  USAGE_FILTERS,
} from './DynamicComponentsHeader'
import { DynamicComponentsOverview } from './DynamicComponentsOverview'
import {
  DynamicComponentListSkeleton,
  DynamicComponentsEmptyState,
} from './DynamicComponentStates'

const BASE_PATH = '/dynamic-components'
const FOCUS_SCOPE_ID = 'dynamic-components-list'

const listStateOptions = {
  read: (params: URLSearchParams) => {
    const usage = params.get('usage') as UsageFilter | null
    return {
      q: params.get('q') ?? '',
      usage: usage && USAGE_FILTERS.includes(usage) ? usage : 'all',
    } as { q: string; usage: UsageFilter }
  },
  write: (state: { q: string; usage: UsageFilter }) => {
    const params = new URLSearchParams()
    if (state.usage !== 'all') params.set('usage', state.usage)
    if (state.q) params.set('q', state.q)
    return params
  },
}

export function DynamicComponentsRouteViewContent() {
  const { t } = useI18n()
  const navigate = useNavigate()
  const params = useParams<{ id?: string }>()
  const queryClient = useQueryClient()
  const [searchParams] = useSearchParams()
  const { items, query } = useDynamicCatalog()
  const usageQuery = useComponentUsage(query.data)
  const report = usageQuery.data
  const applyCatalog = useApplyDynamicCatalog()
  const [listState, setListState] = useUrlListState(listStateOptions)
  const filter = listState.usage
  const search = listState.q

  const statusById = useMemo(
    () => new Map(report?.entries.map((entry) => [entry.entryId, entry])),
    [report],
  )
  const counts = useMemo(() => {
    const result: Record<UsageFilter, number> = {
      all: items.length,
      draftOnly: 0,
      unused: 0,
      used: 0,
    }
    for (const item of items) {
      const status = statusById.get(item.id)?.status
      if (status === 'used' || status === 'draftOnly' || status === 'unused')
        result[status]++
    }
    return result
  }, [items, statusById])

  const visibleItems = useMemo(() => {
    const keyword = search.trim().toLowerCase()
    return items.filter(
      (item) =>
        (filter === 'all' || statusById.get(item.id)?.status === filter) &&
        (!keyword ||
          item.name.toLowerCase().includes(keyword) ||
          item.url.toLowerCase().includes(keyword)),
    )
  }, [filter, items, search, statusById])

  const refreshAll = useCallback(
    () =>
      queryClient.invalidateQueries({
        queryKey: adminQueryKeys.dynamicComponents.root,
      }),
    [queryClient],
  )
  const listSearch = searchParams.toString()
  const closeDetail = useCallback(
    () => navigate({ pathname: BASE_PATH, search: listSearch }),
    [listSearch, navigate],
  )
  const openItem = useCallback(
    (item: DynamicComponentItem, options?: NavigateOptions) =>
      navigate(
        {
          pathname: `${BASE_PATH}/${encodeURIComponent(item.id)}`,
          search: listSearch,
        },
        options,
      ),
    [listSearch, navigate],
  )

  const openEditor = useCallback(
    async (item: DynamicComponentItem | null) => {
      const result = await presentDynamicComponentEditor(item)
      if (!result) return
      applyCatalog(result.catalog)
      const saved = result.catalog.components.find(
        (entry) => entry.url === result.url,
      )
      if (saved?.id) openItem({ ...saved, id: saved.id })
    },
    [applyCatalog, openItem],
  )

  const deleteMutation = useMutation({
    mutationFn: deleteDynamicComponentEntry,
    onError: () => {
      toast.error(t('dynamicComponents.toast.deleteFailed'))
    },
    onSuccess: (catalog, id) => {
      applyCatalog(catalog)
      toast.success(t('dynamicComponents.toast.deleted'))
      if (params.id === id) closeDetail()
    },
  })
  const versionCleanup = useRunComponentCleanup(() => void refreshAll())

  const requestDelete = useCallback(
    async (item: DynamicComponentItem) => {
      const confirmed = await confirmDialog({
        confirmText: t('common.delete'),
        description: t('dynamicComponents.delete.description'),
        destructive: true,
        title: t('dynamicComponents.delete.title', { name: item.name }),
      })
      if (confirmed) deleteMutation.mutate(item.id)
    },
    [deleteMutation, t],
  )

  const actions = useMemo<ListAction<DynamicComponentItem>[]>(
    () => [
      {
        icon: Pencil,
        key: 'edit',
        label: t('dynamicComponents.detail.edit'),
        run: (targets) => void openEditor(targets[0]),
      },
      {
        danger: true,
        icon: Trash2,
        key: 'delete',
        label: t('dynamicComponents.detail.delete'),
        run: (targets) => void requestDelete(targets[0]),
      },
    ],
    [openEditor, requestDelete, t],
  )

  const { selection } = useListKeyboard<DynamicComponentItem>({
    actions,
    defaultExtras: false,
    getId: (item) => item.id,
    items: visibleItems,
    onItemFocus: (id) => {
      const item = visibleItems.find((entry) => entry.id === id)
      if (item) openItem(item, { replace: true })
    },
    scopeId: FOCUS_SCOPE_ID,
  })

  const ctxValue = useMemo(
    () => ({
      deletingKey: versionCleanup.isPending
        ? (versionCleanup.variables?.[0]?.key ?? null)
        : null,
      onBack: closeDetail,
      onDelete: (item: DynamicComponentItem) => void requestDelete(item),
      onDeleteCandidate: (candidate: ComponentCleanupCandidate) =>
        versionCleanup.mutate([candidate]),
      onEdit: (item: DynamicComponentItem) => void openEditor(item),
      usage: report,
    }),
    [closeDetail, openEditor, report, requestDelete, versionCleanup],
  )

  const openCleanup = () => {
    if (!report) return
    void openComponentCleanupDialog(report).then((result) => {
      if (result) void refreshAll()
    })
  }
  const pageEmpty = query.isSuccess && items.length === 0

  return (
    <DynamicComponentsRouteContext.Provider value={ctxValue}>
      <MasterDetailShell
        detailScopeId={`${FOCUS_SCOPE_ID}-detail`}
        empty={
          pageEmpty ? (
            <DynamicComponentsEmptyState
              onCreate={() => void openEditor(null)}
            />
          ) : undefined
        }
        emptyDetail={
          <DynamicComponentsOverview
            items={items}
            onCleanup={openCleanup}
            onOpen={(item) => openItem(item)}
            report={report}
            usageState={
              usageQuery.isError
                ? 'error'
                : usageQuery.isPending
                  ? 'loading'
                  : 'ready'
            }
          />
        }
        header={
          <DynamicComponentsHeader
            counts={counts}
            filter={filter}
            onCleanup={openCleanup}
            onCreate={() => void openEditor(null)}
            onFilterChange={(next) => setListState({ usage: next })}
            onRefresh={() => void refreshAll()}
            onSearchChange={(next) => setListState({ q: next })}
            refreshing={query.isFetching || usageQuery.isFetching}
            report={report}
            search={search}
            showTabRow={!pageEmpty}
            total={items.length}
          />
        }
        list={
          <FocusScope
            className="outline-hidden h-full min-h-0"
            id={FOCUS_SCOPE_ID}
          >
            <Scroll className="h-full">
              {query.isLoading && items.length === 0 ? (
                <DynamicComponentListSkeleton />
              ) : visibleItems.length === 0 ? (
                <p className="px-4 py-10 text-center text-sm text-fg-subtle">
                  {t('dynamicComponents.noMatch')}
                </p>
              ) : (
                <DynamicComponentList
                  actions={actions}
                  cursorId={selection.cursorId}
                  items={visibleItems}
                  onSelect={(item) => openItem(item)}
                  reports={statusById}
                  selectedId={params.id ?? null}
                />
              )}
            </Scroll>
          </FocusScope>
        }
      />
    </DynamicComponentsRouteContext.Provider>
  )
}
