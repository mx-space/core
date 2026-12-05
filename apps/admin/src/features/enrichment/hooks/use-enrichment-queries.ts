import { useQuery } from '@tanstack/react-query'

import {
  getEnrichmentCaptureQuota,
  getEnrichmentCaptures,
  getEnrichmentList,
  getEnrichmentProviders,
} from '~/api/enrichment'
import { adminQueryKeys } from '~/query/keys'

import type { EnrichmentSource } from '../types/enrichment'
import { formatBytes } from '../utils/enrichment'
import type { EnrichmentListParams } from './use-enrichment-list-params'

export function useEnrichmentQueries(
  source: EnrichmentSource,
  listParams: EnrichmentListParams,
) {
  const cacheQueryParams = {
    filterMode: listParams.filter,
    page: listParams.page,
    size: listParams.size,
  }
  const cacheQuery = useQuery({
    enabled: source === 'cache',
    placeholderData: (previous) => previous,
    queryFn: () =>
      getEnrichmentList({
        onlyFailed: listParams.filter === 'failed',
        page: listParams.page,
        size: listParams.size,
      }),
    queryKey: adminQueryKeys.enrichment.cacheList(cacheQueryParams),
  })

  const captureQueryParams = {
    order: listParams.order,
    page: listParams.page,
    size: listParams.size,
    sort: listParams.sort,
  }
  const captureQuery = useQuery({
    enabled: source === 'screenshots',
    placeholderData: (previous) => previous,
    queryFn: () => getEnrichmentCaptures(captureQueryParams),
    queryKey: adminQueryKeys.enrichment.captureList(captureQueryParams),
  })

  const quotaQuery = useQuery({
    enabled: source === 'screenshots',
    queryFn: getEnrichmentCaptureQuota,
    queryKey: adminQueryKeys.enrichment.captureQuota(),
    staleTime: 30_000,
  })

  const providersQuery = useQuery({
    queryFn: getEnrichmentProviders,
    queryKey: adminQueryKeys.enrichment.providers(),
    staleTime: 30_000,
  })

  const quotaLabel = quotaQuery.data
    ? `${formatBytes(quotaQuery.data.used.totalBytes)} / ${formatBytes(
        quotaQuery.data.cap.maxTotalBytes,
      )}`
    : null

  return {
    cacheQuery,
    cacheRows: cacheQuery.data?.data ?? [],
    cacheTotal: cacheQuery.data?.pagination?.total ?? 0,
    captureQuery,
    captureRows: captureQuery.data?.data ?? [],
    captureTotal: captureQuery.data?.pagination?.total ?? 0,
    providersQuery,
    quotaLabel,
    quotaQuery,
  }
}
