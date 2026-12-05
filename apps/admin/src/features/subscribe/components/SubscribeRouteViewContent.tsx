import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Mail, MailX, RefreshCw, Search, Trash2, Users } from 'lucide-react'
import { useEffect, useState } from 'react'
import { toast } from 'sonner'

import {
  getSubscribers,
  getSubscribeStatus,
  unsubscribeBatch,
  updateSubscribeEnabled,
} from '~/api/subscribe'
import { APP_SHELL_HEADER_HEIGHT_CLASS } from '~/constants/layout'
import { useI18n } from '~/i18n'
import { adminQueryKeys } from '~/query/keys'
import { confirmDialog } from '~/ui/feedback/confirm'
import { MobileHeaderAffordance } from '~/ui/layout/mobile-header-affordance'
import { Button } from '~/ui/primitives/button'
import { Checkbox } from '~/ui/primitives/checkbox'
import { Scroll } from '~/ui/primitives/scroll'
import { FormSwitch } from '~/ui/primitives/switch'
import { TextInput } from '~/ui/primitives/text-field'
import { cn } from '~/utils/cn'

import { pageSize, subscribeQueryKey } from '../constants'
import { StatCard } from './StatCard'
import { SubscribeEmptyState } from './SubscribeEmptyState'
import { SubscriberRow } from './SubscriberRow'
import { SubscriberSkeletonList } from './SubscriberSkeletonList'
import { buildUnsubscribeRequest } from '../utils/delete-scope'

export function SubscribeRouteViewContent() {
  const { t } = useI18n()
  const queryClient = useQueryClient()
  const [page, setPage] = useState(1)
  const [searchQuery, setSearchQuery] = useState('')
  const [appliedSearch, setAppliedSearch] = useState('')
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set())
  const [allMatching, setAllMatching] = useState(false)

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setAppliedSearch(searchQuery.trim())
    }, 300)
    return () => window.clearTimeout(timer)
  }, [searchQuery])

  useEffect(() => {
    setPage(1)
    setSelectedIds(new Set())
    setAllMatching(false)
  }, [appliedSearch])

  const statusQuery = useQuery({
    queryFn: getSubscribeStatus,
    queryKey: adminQueryKeys.subscribe.status(),
  })

  const listQuery = useQuery({
    queryFn: () =>
      getSubscribers({ page, search: appliedSearch, size: pageSize }),
    queryKey: adminQueryKeys.subscribe.list({
      page,
      search: appliedSearch,
      size: pageSize,
    }),
  })

  const subscribers = listQuery.data?.data ?? []
  const pagination = listQuery.data?.pagination
  const totalCount = pagination?.total ?? 0
  const subscribeEnabled = Boolean(statusQuery.data?.enable)

  const isAllSelected =
    subscribers.length > 0 &&
    subscribers.every((subscriber) => selectedIds.has(subscriber.id))
  const selectedCount = allMatching ? totalCount : selectedIds.size
  const canSelectAllMatching =
    isAllSelected && !allMatching && totalCount > subscribers.length

  const clearSelection = () => {
    setSelectedIds(new Set())
    setAllMatching(false)
  }

  const invalidateSubscribe = async () => {
    await queryClient.invalidateQueries({ queryKey: subscribeQueryKey })
  }

  const toggleMutation = useMutation({
    mutationFn: updateSubscribeEnabled,
    onSuccess: async () => {
      toast.success(t('subscribe.toggle.success'))
      await invalidateSubscribe()
    },
    onError: () => {
      toast.error(t('subscribe.toggle.failed'))
    },
  })

  const deleteMutation = useMutation({
    mutationFn: unsubscribeBatch,
    onSuccess: async (result) => {
      toast.success(t('subscribe.toast.delete', { count: result.deletedCount }))
      clearSelection()
      await invalidateSubscribe()
    },
    onError: () => {
      toast.error(t('subscribe.toast.deleteFailed'))
    },
  })

  const toggleSelect = (id: string, checked: boolean) => {
    setAllMatching(false)
    setSelectedIds((current) => {
      const next = new Set(current)
      if (checked) next.add(id)
      else next.delete(id)
      return next
    })
  }

  const toggleSelectAll = () => {
    setAllMatching(false)
    setSelectedIds(() =>
      isAllSelected
        ? new Set()
        : new Set(subscribers.map((subscriber) => subscriber.id)),
    )
  }

  const deleteSelected = async () => {
    const request = buildUnsubscribeRequest({
      allMatching,
      emails: subscribers
        .filter((subscriber) => selectedIds.has(subscriber.id))
        .map((subscriber) => subscriber.email),
      search: appliedSearch,
    })
    if (!request) return
    const ok = await confirmDialog({
      confirmText: t('subscribe.list.batchDelete'),
      description: appliedSearch
        ? t('subscribe.confirm.deleteMatchingDescription', {
            count: selectedCount,
            search: appliedSearch,
          })
        : t('subscribe.confirm.deleteDescription', { count: selectedCount }),
      destructive: true,
      title: t('subscribe.confirm.deleteTitle', { count: selectedCount }),
    })
    if (ok) deleteMutation.mutate(request)
  }

  const deleteOne = async (email: string) => {
    const ok = await confirmDialog({
      confirmText: t('subscribe.row.delete'),
      description: email,
      destructive: true,
      title: t('subscribe.confirm.deleteTitle', { count: 1 }),
    })
    if (ok) deleteMutation.mutate({ emails: [email] })
  }

  return (
    <section className="flex h-full min-h-0 flex-col bg-background">
      <div
        className={cn(
          'flex shrink-0 items-center justify-between gap-3 border-b border-neutral-200 px-4 dark:border-neutral-800',
          APP_SHELL_HEADER_HEIGHT_CLASS,
        )}
      >
        <div className="flex min-w-0 items-center gap-2">
          <MobileHeaderAffordance />
          <h2 className="inline-flex min-w-0 items-center gap-2 text-lg font-semibold text-neutral-950 dark:text-neutral-50">
            <Mail aria-hidden="true" className="size-4" />
            <span className="truncate">{t('subscribe.title')}</span>
          </h2>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <span className="hidden text-xs text-neutral-500 sm:inline dark:text-neutral-400">
            {t('subscribe.countSuffix', { count: totalCount })}
          </span>
          <Button
            aria-label={t('subscribe.refreshAria')}
            className="h-8 px-2"
            onClick={() => {
              void invalidateSubscribe()
            }}
            type="button"
            variant="subtle"
          >
            <RefreshCw aria-hidden="true" className="size-4" />
          </Button>
        </div>
      </div>

      <div className="grid shrink-0 grid-cols-1 gap-4 border-b border-neutral-200 p-4 sm:grid-cols-3 dark:border-neutral-800">
        <StatCard
          icon={Users}
          label={t('subscribe.stat.total')}
          value={totalCount}
        />
        <StatCard
          icon={subscribeEnabled ? Mail : MailX}
          label={t('subscribe.stat.feature')}
          tone={subscribeEnabled ? 'success' : 'warning'}
          value={
            subscribeEnabled
              ? t('subscribe.stat.enabled')
              : t('subscribe.stat.disabled')
          }
        />
        <div className="rounded border border-neutral-200 bg-white p-4 dark:border-neutral-800 dark:bg-neutral-950">
          <FormSwitch
            checked={subscribeEnabled}
            disabled={toggleMutation.isPending}
            label={t('subscribe.toggle.label')}
            description={t('subscribe.toggle.description')}
            onCheckedChange={(checked) => toggleMutation.mutate(checked)}
          />
        </div>
      </div>

      <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
        <div className="flex shrink-0 items-center gap-4 border-b border-neutral-200 px-4 py-3 dark:border-neutral-800">
          <Checkbox
            aria-label={t('subscribe.list.selectAllAria')}
            checked={isAllSelected}
            indeterminate={selectedCount > 0 && !isAllSelected}
            onCheckedChange={toggleSelectAll}
          />
          <div className="relative flex-1">
            <Search
              aria-hidden="true"
              className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-neutral-400"
            />
            <TextInput
              controlClassName="pl-9"
              onChange={setSearchQuery}
              placeholder={t('subscribe.list.searchPlaceholder')}
              value={searchQuery}
            />
          </div>
          {selectedCount > 0 ? (
            <div className="flex items-center gap-2">
              <span className="text-sm font-medium text-fg-muted tabular-nums">
                {t('subscribe.list.selected', { count: selectedCount })}
              </span>
              {canSelectAllMatching ? (
                <Button
                  className="h-8 px-2"
                  onClick={() => setAllMatching(true)}
                  type="button"
                  variant="subtle"
                >
                  {appliedSearch
                    ? t('subscribe.list.selectAllMatching', {
                        count: totalCount,
                      })
                    : t('subscribe.list.selectEveryone', { count: totalCount })}
                </Button>
              ) : null}
              <Button
                className="h-8 px-2"
                onClick={clearSelection}
                type="button"
                variant="subtle"
              >
                {t('subscribe.list.deselectAll')}
              </Button>
              <Button
                className="h-8 px-2 text-danger"
                disabled={deleteMutation.isPending}
                onClick={() => void deleteSelected()}
                type="button"
                variant="subtle"
              >
                <Trash2 aria-hidden="true" className="size-3.5" />
                {t('subscribe.list.batchDelete')}
              </Button>
            </div>
          ) : (
            <span className="text-sm text-neutral-500">
              {t('subscribe.list.totalSuffix', { count: totalCount })}
            </span>
          )}
        </div>

        <Scroll className="flex-1">
          {listQuery.isLoading && subscribers.length === 0 ? (
            <SubscriberSkeletonList />
          ) : subscribers.length === 0 ? (
            <SubscribeEmptyState hasSearch={Boolean(appliedSearch)} />
          ) : (
            subscribers.map((subscriber) => (
              <SubscriberRow
                key={subscriber.id}
                onDelete={() => void deleteOne(subscriber.email)}
                onSelect={(checked) => toggleSelect(subscriber.id, checked)}
                selected={allMatching || selectedIds.has(subscriber.id)}
                subscriber={subscriber}
              />
            ))
          )}
        </Scroll>

        {pagination && pagination.totalPage > 1 ? (
          <div className="flex shrink-0 items-center justify-end gap-2 border-t border-neutral-200 px-4 py-3 text-sm text-neutral-500 dark:border-neutral-800 dark:text-neutral-400">
            <Button
              disabled={!pagination.hasPrevPage}
              onClick={() => setPage((current) => Math.max(1, current - 1))}
              type="button"
              variant="subtle"
            >
              {t('common.pagination.previousPage')}
            </Button>
            <span>
              {pagination.currentPage} / {pagination.totalPage}
            </span>
            <Button
              disabled={!pagination.hasNextPage}
              onClick={() =>
                setPage((current) =>
                  Math.min(pagination.totalPage, current + 1),
                )
              }
              type="button"
              variant="subtle"
            >
              {t('common.pagination.nextPage')}
            </Button>
          </div>
        ) : null}
      </div>
    </section>
  )
}
