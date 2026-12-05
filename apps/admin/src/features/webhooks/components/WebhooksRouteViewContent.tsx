import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Pencil, Plus, Power, PowerOff, RefreshCw, Trash2 } from 'lucide-react'
import { useCallback, useMemo } from 'react'
import { useNavigate, useParams } from 'react-router'
import { toast } from 'sonner'

import type { WebhookModel } from '~/api/webhooks'
import { deleteWebhook, getWebhooks, updateWebhook } from '~/api/webhooks'
import { useI18n } from '~/i18n'
import { adminQueryKeys } from '~/query/keys'
import { confirmDialog } from '~/ui/feedback/confirm'
import { MasterDetailShell } from '~/ui/layout/master-detail-shell'
import { PageHeader } from '~/ui/layout/page-layout'
import type { ListAction } from '~/ui/list-actions'
import { Scroll } from '~/ui/primitives/scroll'

import { webhooksQueryKey } from '../constants'
import { presentWebhookEditor } from './WebhookEditorModal'
import { WebhookList } from './WebhookList'
import { WebhookOverview } from './WebhookOverview'
import { WebhooksRouteContext } from './webhooks-route-context'
import { WebhookListSkeleton, WebhookPageEmptyState } from './WebhookStates'

export function WebhooksRouteViewContent() {
  const { t } = useI18n()
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  const params = useParams<{ id?: string }>()
  const detailId = params.id ?? null

  const webhooksQuery = useQuery({
    queryFn: getWebhooks,
    queryKey: adminQueryKeys.webhooks.list(),
  })

  const webhooks = webhooksQuery.data ?? []

  const invalidateWebhooks = useCallback(async () => {
    await queryClient.invalidateQueries({ queryKey: webhooksQueryKey })
  }, [queryClient])

  const closeDetail = useCallback(() => {
    navigate('/webhooks')
  }, [navigate])

  const deleteMutation = useMutation({
    mutationFn: deleteWebhook,
    onSuccess: async (_result, id) => {
      toast.success(t('webhooks.toast.deleted'))
      if (detailId === id) closeDetail()
      await invalidateWebhooks()
    },
    onError: () => {
      toast.error(t('webhooks.toast.deleteFailed'))
    },
  })

  const toggleMutation = useMutation({
    mutationFn: (webhook: WebhookModel) =>
      updateWebhook(webhook.id, { enabled: !webhook.enabled }),
    onSuccess: async () => {
      toast.success(t('webhooks.toast.updated'))
      await invalidateWebhooks()
    },
    onError: () => {
      toast.error(t('webhooks.editor.saveFailed'))
    },
  })

  const openEditor = useCallback(
    async (webhook: WebhookModel | null) => {
      const saved = await presentWebhookEditor(webhook)
      if (saved) {
        await invalidateWebhooks()
        navigate(`/webhooks/${saved.id}`)
      }
    },
    [invalidateWebhooks, navigate],
  )

  const requestDelete = useCallback(
    async (webhook: WebhookModel) => {
      const ok = await confirmDialog({
        confirmText: t('webhooks.detail.delete'),
        description: t('webhooks.detail.deleteDescription', {
          url: webhook.payloadUrl || webhook.url,
        }),
        destructive: true,
        title: t('webhooks.detail.deleteTitle'),
      })
      if (ok) deleteMutation.mutate(webhook.id)
    },
    [deleteMutation, t],
  )

  const actions = useMemo<ListAction<WebhookModel>[]>(
    () => [
      {
        icon: Pencil,
        key: 'edit',
        label: t('webhooks.detail.edit'),
        run: (targets) => void openEditor(targets[0]),
      },
      {
        available: (targets) => !targets[0]?.enabled,
        icon: Power,
        key: 'enable',
        label: t('webhooks.action.enable'),
        run: (targets) => toggleMutation.mutate(targets[0]),
      },
      {
        available: (targets) => Boolean(targets[0]?.enabled),
        icon: PowerOff,
        key: 'disable',
        label: t('webhooks.action.disable'),
        run: (targets) => toggleMutation.mutate(targets[0]),
      },
      {
        danger: true,
        icon: Trash2,
        key: 'delete',
        label: t('webhooks.detail.delete'),
        run: (targets) => void requestDelete(targets[0]),
      },
    ],
    [openEditor, requestDelete, t, toggleMutation],
  )

  const ctxValue = useMemo(
    () => ({
      onBack: closeDetail,
      onDelete: (webhook: WebhookModel) => void requestDelete(webhook),
      onEdit: (webhook: WebhookModel) => openEditor(webhook),
    }),
    [closeDetail, requestDelete, openEditor],
  )

  const enabledCount = webhooks.filter((webhook) => webhook.enabled).length
  const isEmpty = !webhooksQuery.isLoading && webhooks.length === 0

  return (
    <WebhooksRouteContext.Provider value={ctxValue}>
      <MasterDetailShell
        empty={
          isEmpty ? (
            <WebhookPageEmptyState onCreate={() => void openEditor(null)} />
          ) : undefined
        }
        emptyDetail={
          <WebhookOverview
            onSelect={(webhook) => navigate(`/webhooks/${webhook.id}`)}
            webhooks={webhooks}
          />
        }
        header={
          <PageHeader
            actions={[
              {
                disabled: webhooksQuery.isFetching,
                icon: RefreshCw,
                iconOnly: true,
                kind: 'button',
                label: t('webhooks.refreshAria'),
                onClick: () => void invalidateWebhooks(),
              },
              {
                icon: Plus,
                kind: 'button',
                label: t('webhooks.create'),
                onClick: () => void openEditor(null),
                primary: true,
              },
            ]}
            count={
              webhooks.length > 0
                ? t('webhooks.enabledCount', {
                    enabled: enabledCount,
                    total: webhooks.length,
                  })
                : undefined
            }
          />
        }
        list={
          <Scroll className="h-full">
            {webhooksQuery.isLoading && webhooks.length === 0 ? (
              <WebhookListSkeleton />
            ) : (
              <WebhookList
                actions={actions}
                onSelect={(webhook) => {
                  navigate(`/webhooks/${webhook.id}`)
                }}
                selectedId={detailId}
                webhooks={webhooks}
              />
            )}
          </Scroll>
        }
      />
    </WebhooksRouteContext.Provider>
  )
}
