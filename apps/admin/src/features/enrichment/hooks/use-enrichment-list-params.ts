import { useCallback } from 'react'
import { useSearchParams } from 'react-router'

import { defaultPageSize } from '../constants'
import type {
  CacheFilterMode,
  CaptureSortField,
  SortOrder,
} from '../types/enrichment'

export interface EnrichmentListParams {
  filter: CacheFilterMode
  order: SortOrder
  page: number
  size: number
  sort: CaptureSortField
}

const defaults: EnrichmentListParams = {
  filter: 'all',
  order: 'desc',
  page: 1,
  size: defaultPageSize,
  sort: 'last_accessed',
}

const captureSortFields: CaptureSortField[] = [
  'bytes',
  'created',
  'last_accessed',
]

function readPositiveInt(value: null | string, fallback: number) {
  const n = Number(value)
  return Number.isInteger(n) && n > 0 ? n : fallback
}

export function readEnrichmentListParams(
  searchParams: URLSearchParams,
): EnrichmentListParams {
  const sort = searchParams.get('sort')
  return {
    filter: searchParams.get('filter') === 'failed' ? 'failed' : 'all',
    order: searchParams.get('order') === 'asc' ? 'asc' : 'desc',
    page: readPositiveInt(searchParams.get('page'), defaults.page),
    size: readPositiveInt(searchParams.get('size'), defaults.size),
    sort: captureSortFields.includes(sort as CaptureSortField)
      ? (sort as CaptureSortField)
      : defaults.sort,
  }
}

export function useEnrichmentListParams() {
  const [searchParams, setSearchParams] = useSearchParams()
  const params = readEnrichmentListParams(searchParams)

  const update = useCallback(
    (patch: Partial<EnrichmentListParams>) => {
      setSearchParams(
        (current) => {
          const next = new URLSearchParams(current)
          const merged = { ...readEnrichmentListParams(current), ...patch }
          for (const key of Object.keys(defaults) as Array<
            keyof EnrichmentListParams
          >) {
            if (merged[key] === defaults[key]) next.delete(key)
            else next.set(key, String(merged[key]))
          }
          return next
        },
        { replace: true },
      )
    },
    [setSearchParams],
  )

  return [params, update] as const
}
