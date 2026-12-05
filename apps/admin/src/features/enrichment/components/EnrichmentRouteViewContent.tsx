import { useQueryClient } from '@tanstack/react-query'
import { Eraser, RefreshCw } from 'lucide-react'
import { useCallback, useMemo, useState } from 'react'
import {
  useLocation,
  useNavigate,
  useParams,
  useSearchParams,
} from 'react-router'

import { useI18n } from '~/i18n'
import { MasterDetailShell } from '~/ui/layout/master-detail-shell'
import type { HeaderAction } from '~/ui/layout/page-layout'
import { AppPage } from '~/ui/layout/page-layout'

import { enrichmentQueryKey } from '../constants'
import { useEnrichmentListParams } from '../hooks/use-enrichment-list-params'
import { useEnrichmentQueries } from '../hooks/use-enrichment-queries'
import {
  useCacheRowActions,
  useCaptureRowActions,
} from '../hooks/use-enrichment-row-actions'
import type { EnrichmentSource, ProbeHistoryEntry } from '../types/enrichment'
import { isEnrichmentSource } from '../utils/enrichment'
import { CacheListPanel } from './CacheListPanel'
import { CaptureListPanel } from './CaptureListPanel'
import { EnrichmentRouteContext } from './enrichment-route-context'
import { CaptureControls, FilterSegment } from './EnrichmentControls'
import { EnrichmentHeader } from './EnrichmentHeader'
import {
  EnrichmentCenteredEmpty,
  EnrichmentOverview,
} from './EnrichmentOverview'
import { ProbeListPanel } from './ProbeListPanel'

export function EnrichmentRouteViewContent() {
  const { t } = useI18n()
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  const location = useLocation()
  const params = useParams<{ id?: string }>()
  const [searchParams] = useSearchParams()
  const [listParams, updateListParams] = useEnrichmentListParams()

  const onProbeRoute = location.pathname === '/enrichment/probe'
  const detailId = !onProbeRoute && params.id ? params.id : null
  const sourceParam = searchParams.get('source')
  const source: EnrichmentSource = onProbeRoute
    ? 'probe'
    : isEnrichmentSource(sourceParam)
      ? sourceParam
      : 'cache'
  const listSearch = location.search

  const [probeHistory, setProbeHistory] = useState<ProbeHistoryEntry[]>([])
  const [selectedProbeId, setSelectedProbeId] = useState<string | null>(null)

  const {
    cacheQuery,
    cacheRows,
    cacheTotal,
    captureQuery,
    captureRows,
    captureTotal,
    providersQuery,
    quotaLabel,
    quotaQuery,
  } = useEnrichmentQueries(source, listParams)

  const switchSource = useCallback(
    (next: EnrichmentSource) => {
      if (next === 'probe') navigate('/enrichment/probe', { replace: true })
      else if (next === 'screenshots')
        navigate('/enrichment?source=screenshots', { replace: true })
      else navigate('/enrichment', { replace: true })
    },
    [navigate],
  )

  const closeDetail = useCallback(() => {
    navigate(
      source === 'probe' ? '/enrichment/probe' : `/enrichment${listSearch}`,
    )
  }, [listSearch, navigate, source])

  const invalidateAll = useCallback(
    () => queryClient.invalidateQueries({ queryKey: enrichmentQueryKey }),
    [queryClient],
  )

  const openRow = useCallback(
    (id: string) => {
      navigate(`/enrichment/${encodeURIComponent(id)}${listSearch}`)
    },
    [listSearch, navigate],
  )

  const jumpToScreenshot = useCallback(
    (id: string) => {
      navigate(`/enrichment/${encodeURIComponent(id)}?source=screenshots`)
    },
    [navigate],
  )

  const handleCaptureDeleted = useCallback(
    (id: string) => {
      if (detailId === id) {
        navigate(`/enrichment${listSearch}`, { replace: true })
      }
    },
    [detailId, listSearch, navigate],
  )

  const cacheActions = useCacheRowActions({ invalidateAll })
  const captureActions = useCaptureRowActions({
    invalidateAll,
    onDeleted: handleCaptureDeleted,
    quota: quotaQuery.data ?? null,
  })

  const pushProbeEntry = useCallback((entry: ProbeHistoryEntry) => {
    setProbeHistory((current) => [entry, ...current].slice(0, 20))
  }, [])

  const routeContextValue = useMemo(
    () => ({
      source,
      cacheRows,
      captureRows,
      quota: quotaQuery.data ?? null,
      probeHistory,
      selectedProbeId,
      onSelectProbe: setSelectedProbeId,
      onPushProbeEntry: pushProbeEntry,
      onBack: closeDetail,
      onJumpToScreenshot: jumpToScreenshot,
      onCaptureDeleted: handleCaptureDeleted,
      invalidateAll,
    }),
    [
      cacheRows,
      captureRows,
      closeDetail,
      handleCaptureDeleted,
      invalidateAll,
      jumpToScreenshot,
      probeHistory,
      pushProbeEntry,
      quotaQuery.data,
      selectedProbeId,
      source,
    ],
  )

  const activeQuery = source === 'screenshots' ? captureQuery : cacheQuery
  const wholeEmpty =
    !detailId &&
    ((source === 'cache' &&
      listParams.filter === 'all' &&
      cacheQuery.isSuccess &&
      cacheTotal === 0) ||
      (source === 'screenshots' &&
        captureQuery.isSuccess &&
        captureTotal === 0))

  const headerActions: HeaderAction[] =
    source === 'probe'
      ? [
          {
            disabled: probeHistory.length === 0,
            icon: Eraser,
            iconOnly: true,
            kind: 'button',
            label: t('enrichment.probe.clear'),
            onClick: () => {
              setProbeHistory([])
              setSelectedProbeId(null)
            },
          },
        ]
      : [
          {
            disabled: activeQuery.isFetching,
            icon: RefreshCw,
            iconOnly: true,
            kind: 'button',
            label: t('common.refresh'),
            onClick: () => {
              void activeQuery.refetch()
              void providersQuery.refetch()
              if (source === 'screenshots') void quotaQuery.refetch()
            },
          },
        ]

  const trailing = wholeEmpty ? null : source === 'cache' ? (
    <FilterSegment
      onChange={(filter) => updateListParams({ filter, page: 1 })}
      value={listParams.filter}
    />
  ) : source === 'screenshots' ? (
    <CaptureControls
      onOrderChange={(order) => updateListParams({ order, page: 1 })}
      onSortChange={(sort) => updateListParams({ page: 1, sort })}
      order={listParams.order}
      sort={listParams.sort}
    />
  ) : null

  const header = (
    <EnrichmentHeader
      actions={headerActions}
      count={
        source === 'cache'
          ? cacheQuery.isSuccess
            ? cacheTotal
            : undefined
          : source === 'screenshots'
            ? captureQuery.isSuccess
              ? captureTotal
              : undefined
            : probeHistory.length
      }
      onSourceChange={switchSource}
      providers={providersQuery.data ?? null}
      source={source}
      trailing={trailing}
    />
  )

  const overview =
    source === 'screenshots' ? (
      <EnrichmentOverview
        items={captureRows.slice(0, 5).map((row) => ({
          id: row.enrichmentId,
          subtitle: row.url,
          title: row.title || row.url,
        }))}
        onOpen={openRow}
        providers={null}
        quota={quotaLabel}
        sentence={t('enrichment.overview.captureSentence', {
          count: captureTotal,
        })}
      />
    ) : (
      <EnrichmentOverview
        items={cacheRows.slice(0, 5).map((row) => ({
          id: row.id,
          subtitle: row.url,
          title: row.normalized.title || row.url,
        }))}
        onOpen={openRow}
        providers={providersQuery.data ?? null}
        quota={null}
        sentence={t('enrichment.overview.cacheSentence', { count: cacheTotal })}
      />
    )

  const changePageSize = (size: number) => updateListParams({ page: 1, size })

  return (
    <AppPage>
      <EnrichmentRouteContext.Provider value={routeContextValue}>
        <MasterDetailShell
          empty={
            wholeEmpty ? (
              <EnrichmentCenteredEmpty
                actionLabel={t('enrichment.empty.openProbe')}
                onAction={() => switchSource('probe')}
                title={
                  source === 'screenshots'
                    ? t('enrichment.empty.captures')
                    : t('enrichment.empty.cache')
                }
              />
            ) : null
          }
          emptyDetail={overview}
          header={header}
          onDismiss={closeDetail}
          list={
            source === 'cache' ? (
              <CacheListPanel
                actions={cacheActions}
                filterMode={listParams.filter}
                loading={cacheQuery.isLoading}
                onPageChange={(page) => updateListParams({ page })}
                onPageSizeChange={changePageSize}
                onSelect={(row) => openRow(row.id)}
                page={listParams.page}
                pageCount={cacheQuery.data?.pagination?.totalPage ?? 1}
                pageSize={listParams.size}
                rows={cacheRows}
                selectedId={detailId}
              />
            ) : source === 'screenshots' ? (
              <CaptureListPanel
                actions={captureActions}
                loading={captureQuery.isLoading}
                onPageChange={(page) => updateListParams({ page })}
                onPageSizeChange={changePageSize}
                onSelect={(row) => openRow(row.enrichmentId)}
                page={listParams.page}
                pageCount={captureQuery.data?.pagination?.totalPage ?? 1}
                pageSize={listParams.size}
                quota={quotaLabel}
                rows={captureRows}
                selectedId={detailId}
              />
            ) : (
              <ProbeListPanel
                history={probeHistory}
                onSelect={(entry) => setSelectedProbeId(entry.id)}
                selectedId={selectedProbeId}
              />
            )
          }
        />
      </EnrichmentRouteContext.Provider>
    </AppPage>
  )
}
