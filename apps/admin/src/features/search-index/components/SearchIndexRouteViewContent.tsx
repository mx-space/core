import { useMutation, useQueryClient } from '@tanstack/react-query'
import {
  ExternalLink,
  Hammer,
  Layers,
  RefreshCw,
  RotateCcw,
} from 'lucide-react'
import { useCallback, useMemo } from 'react'
import type { NavigateOptions } from 'react-router'
import { useNavigate, useParams } from 'react-router'
import { toast } from 'sonner'

import type { SearchDocumentAdminRow } from '~/api/search-index'
import {
  rebuildSearchIndex,
  rebuildSearchIndexDocument,
} from '~/api/search-index'
import { useI18n } from '~/i18n'
import { confirmDialog } from '~/ui/feedback/confirm'
import { FocusScope } from '~/ui/focus-scope'
import { MasterDetailShell } from '~/ui/layout/master-detail-shell'
import { PageHeader } from '~/ui/layout/page-layout'
import type { ListAction } from '~/ui/list-actions'
import { useListKeyboard } from '~/ui/list-actions'
import { Scroll } from '~/ui/primitives/scroll'

import { searchIndexQueryKey } from '../constants'
import { useSearchIndexDocuments } from '../hooks/use-search-index-documents'
import { buildEditUrl, getErrorMessage } from '../utils/format'
import { SearchIndexRouteContext } from './search-index-route-context'
import { SearchIndexCenteredEmpty } from './SearchIndexCenteredEmpty'
import { SearchIndexEmptyState } from './SearchIndexEmptyState'
import { SearchIndexPagination } from './SearchIndexPagination'
import { SearchIndexRow } from './SearchIndexRow'
import { SearchIndexSkeleton } from './SearchIndexSkeleton'
import { SearchIndexTabRow } from './SearchIndexTabRow'

const FOCUS_SCOPE_ID = 'search-index'
const BASE_PATH = '/maintenance/search-index'

export function SearchIndexRouteViewContent() {
  const { t } = useI18n()
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  const params = useParams<{ id?: string }>()
  const selectedId = params.id ?? null
  const list = useSearchIndexDocuments()
  const { listQueryString, rows } = list
  const querySuffix = listQueryString ? `?${listQueryString}` : ''

  const closeDetail = useCallback(() => {
    navigate(`${BASE_PATH}${querySuffix}`)
  }, [navigate, querySuffix])

  const openRow = useCallback(
    (id: string, options?: NavigateOptions) => {
      navigate(`${BASE_PATH}/${encodeURIComponent(id)}${querySuffix}`, options)
    },
    [navigate, querySuffix],
  )

  useListKeyboard({
    actions: [],
    getId: (row) => row.id,
    items: rows,
    onItemFocus: (id) => openRow(id, { replace: true }),
    resetOn: [
      list.refTypeFilter,
      list.langFilter,
      list.keyword,
      list.page,
      list.pageSize,
    ],
    scopeId: FOCUS_SCOPE_ID,
  })

  const rebuildAllMutation = useMutation({
    mutationFn: rebuildSearchIndex,
    onError: (error: unknown) => {
      toast.error(getErrorMessage(error, t('searchIndex.toast.rebuildFailed')))
    },
    onSuccess: async (result, force) => {
      toast.success(
        t('searchIndex.toast.rebuildAllDone', {
          created: result.created,
          deleted: result.deleted,
          scope: force
            ? t('searchIndex.scope.full')
            : t('searchIndex.scope.incremental'),
          skipped: result.skipped,
          total: result.total,
          updated: result.updated,
        }),
      )
      await queryClient.invalidateQueries({ queryKey: searchIndexQueryKey })
    },
  })

  const confirmRebuild = async (force: boolean) => {
    const ok = await confirmDialog({
      description: t(
        force ? 'searchIndex.confirm.full' : 'searchIndex.confirm.incremental',
      ),
      destructive: force,
      requireText: force ? 'rebuild' : undefined,
      title: t(
        force
          ? 'searchIndex.action.fullRebuild'
          : 'searchIndex.action.incrementalRebuild',
      ),
    })
    if (ok) rebuildAllMutation.mutate(force)
  }

  const rebuildOneMutation = useMutation({
    mutationFn: (row: SearchDocumentAdminRow) =>
      rebuildSearchIndexDocument(row.refType, row.refId),
    onError: (error: unknown) => {
      toast.error(getErrorMessage(error, t('searchIndex.toast.rebuildFailed')))
    },
    onSuccess: async (result) => {
      toast.success(
        t('searchIndex.toast.rebuildOneDone', { count: result.rebuilt }),
      )
      await queryClient.invalidateQueries({ queryKey: searchIndexQueryKey })
    },
  })
  const rebuildOne = rebuildOneMutation.mutate

  const actions = useMemo<ListAction<SearchDocumentAdminRow>[]>(
    () => [
      {
        icon: RotateCcw,
        key: 'rebuild',
        label: t('searchIndex.action.rebuild'),
        run: ([row]) => rebuildOne(row),
      },
      {
        available: ([row]) => buildEditUrl(row.refType, row.refId) != null,
        icon: ExternalLink,
        key: 'view-source',
        label: t('searchIndex.action.viewSource'),
        run: ([row]) => {
          const url = buildEditUrl(row.refType, row.refId)
          if (url) navigate(url)
        },
      },
    ],
    [navigate, rebuildOne, t],
  )

  const routeContextValue = useMemo(
    () => ({
      actions,
      isRebuilding: (id: string) =>
        rebuildOneMutation.isPending && rebuildOneMutation.variables?.id === id,
      onBack: closeDetail,
      onRebuild: rebuildOne,
    }),
    [
      actions,
      closeDetail,
      rebuildOne,
      rebuildOneMutation.isPending,
      rebuildOneMutation.variables,
    ],
  )

  const hasFilters = Boolean(
    list.keyword || list.langFilter || list.refTypeFilter,
  )
  const isEmpty =
    !list.documentsQuery.isLoading &&
    !list.documentsQuery.isError &&
    list.total === 0 &&
    !hasFilters

  const header = (
    <PageHeader
      actions={[
        {
          disabled: list.documentsQuery.isFetching,
          icon: RefreshCw,
          iconOnly: true,
          kind: 'button',
          label: t('common.refresh'),
          onClick: () =>
            void queryClient.invalidateQueries({
              queryKey: searchIndexQueryKey,
            }),
        },
        {
          disabled: rebuildAllMutation.isPending,
          icon: Layers,
          iconOnly: true,
          kind: 'button',
          label: t('searchIndex.action.incrementalRebuild'),
          onClick: () => void confirmRebuild(false),
        },
        {
          disabled: rebuildAllMutation.isPending,
          icon: Hammer,
          iconOnly: true,
          kind: 'button',
          label: t('searchIndex.action.fullRebuild'),
          onClick: () => void confirmRebuild(true),
        },
      ]}
      count={list.total}
    />
  )

  return (
    <SearchIndexRouteContext.Provider value={routeContextValue}>
      <MasterDetailShell
        detailScopeId={`${FOCUS_SCOPE_ID}-detail`}
        empty={
          isEmpty ? (
            <SearchIndexCenteredEmpty
              actionLabel={t('searchIndex.action.incrementalRebuild')}
              onAction={() => void confirmRebuild(false)}
              title={t('searchIndex.empty.index')}
            />
          ) : null
        }
        emptyDetail={
          <SearchIndexCenteredEmpty
            actionLabel={t('searchIndex.action.incrementalRebuild')}
            onAction={() => void confirmRebuild(false)}
            title={t('searchIndex.overview.sentence', { total: list.total })}
          />
        }
        header={
          isEmpty ? (
            header
          ) : (
            <>
              {header}
              <SearchIndexTabRow
                keywordInput={list.keywordInput}
                langFilter={list.langFilter}
                onKeywordInput={list.setKeywordInput}
                onLangFilter={list.setLangFilter}
                onRefType={list.setRefTypeFilter}
                refType={list.refTypeFilter}
              />
            </>
          )
        }
        onDismiss={closeDetail}
        list={
          <FocusScope
            className="outline-hidden flex h-full min-h-0 flex-col"
            id={FOCUS_SCOPE_ID}
          >
            <Scroll className="flex-1">
              {list.documentsQuery.isLoading && rows.length === 0 ? (
                <SearchIndexSkeleton />
              ) : rows.length === 0 ? (
                <SearchIndexEmptyState />
              ) : (
                rows.map((row) => (
                  <SearchIndexRow
                    actions={actions}
                    key={row.id}
                    onSelect={() => openRow(row.id)}
                    row={row}
                    selected={selectedId === row.id}
                  />
                ))
              )}
            </Scroll>
            {list.total > 0 ? (
              <SearchIndexPagination
                onPage={list.setPage}
                onPageSize={list.setPageSize}
                page={list.page}
                pageCount={list.pageCount}
                pageSize={list.pageSize}
              />
            ) : null}
          </FocusScope>
        }
      />
    </SearchIndexRouteContext.Provider>
  )
}
