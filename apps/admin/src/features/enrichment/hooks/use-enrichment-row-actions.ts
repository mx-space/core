import { Camera, ExternalLink, RefreshCw, Trash2 } from 'lucide-react'
import { useMemo } from 'react'
import { toast } from 'sonner'

import {
  deleteEnrichmentCapture,
  invalidateEnrichment,
  recaptureEnrichment,
  refreshEnrichment,
} from '~/api/enrichment'
import { useI18n } from '~/i18n'
import type {
  EnrichmentCaptureJoinedRow,
  EnrichmentCaptureQuota,
  EnrichmentRow,
} from '~/models/enrichment'
import { confirmDialog } from '~/ui/feedback/confirm'
import type { ListAction } from '~/ui/list-actions'

import {
  getErrorMessage,
  getRecaptureDisabledReason,
} from '../utils/enrichment'

function openExternal(url: string) {
  window.open(url, '_blank', 'noopener,noreferrer')
}

export function useCacheRowActions(options: {
  invalidateAll: () => Promise<void>
}) {
  const { t } = useI18n()
  const { invalidateAll } = options

  return useMemo<ListAction<EnrichmentRow>[]>(
    () => [
      {
        icon: ExternalLink,
        key: 'open-original',
        label: t('enrichment.cache.openOriginal'),
        run: ([row]) => {
          if (row) openExternal(row.url)
        },
      },
      {
        icon: RefreshCw,
        key: 'refresh',
        label: t('enrichment.cache.refresh'),
        run: async ([row]) => {
          if (!row) return
          try {
            await refreshEnrichment(row.provider, row.externalId, row.locale)
            toast.success(t('enrichment.cache.refreshed'))
            await invalidateAll()
          } catch (error) {
            toast.error(
              getErrorMessage(error, t('enrichment.cache.refreshFailed')),
            )
          }
        },
      },
      {
        danger: true,
        icon: Trash2,
        key: 'invalidate',
        label: t('enrichment.cache.invalidate'),
        run: async ([row]) => {
          if (!row) return
          const ok = await confirmDialog({
            destructive: true,
            title: t('enrichment.cache.confirmInvalidate'),
          })
          if (!ok) return
          try {
            await invalidateEnrichment(row.provider, row.externalId)
            toast.success(t('enrichment.cache.invalidated'))
            await invalidateAll()
          } catch (error) {
            toast.error(
              getErrorMessage(error, t('enrichment.cache.invalidateFailed')),
            )
          }
        },
      },
    ],
    [invalidateAll, t],
  )
}

export function useCaptureRowActions(options: {
  invalidateAll: () => Promise<void>
  onDeleted: (enrichmentId: string) => void
  quota: EnrichmentCaptureQuota | null
}) {
  const { t } = useI18n()
  const { invalidateAll, onDeleted, quota } = options

  return useMemo<ListAction<EnrichmentCaptureJoinedRow>[]>(
    () => [
      {
        icon: ExternalLink,
        key: 'open-original',
        label: t('enrichment.capture.openOriginal'),
        run: ([row]) => {
          if (row) openExternal(row.url)
        },
      },
      {
        available: () => !getRecaptureDisabledReason(quota, t),
        icon: Camera,
        key: 'recapture',
        label: t('enrichment.capture.recapture'),
        run: async ([row]) => {
          if (!row) return
          try {
            await recaptureEnrichment(row.enrichmentId)
            toast.success(t('enrichment.capture.recaptured'))
            await invalidateAll()
          } catch (error) {
            toast.error(
              getErrorMessage(error, t('enrichment.capture.recaptureFailed')),
            )
          }
        },
      },
      {
        danger: true,
        icon: Trash2,
        key: 'delete',
        label: t('enrichment.capture.delete'),
        run: async ([row]) => {
          if (!row) return
          const ok = await confirmDialog({
            destructive: true,
            title: t('enrichment.capture.confirmDelete'),
          })
          if (!ok) return
          try {
            await deleteEnrichmentCapture(row.enrichmentId)
            toast.success(t('enrichment.capture.deleted'))
            onDeleted(row.enrichmentId)
            await invalidateAll()
          } catch (error) {
            toast.error(
              getErrorMessage(error, t('enrichment.capture.deleteFailed')),
            )
          }
        },
      },
    ],
    [invalidateAll, onDeleted, quota, t],
  )
}
