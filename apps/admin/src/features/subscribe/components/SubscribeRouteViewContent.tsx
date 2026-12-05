import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Mail, MailX, RefreshCw, Users } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { toast } from 'sonner'

import {
  getSubscribers,
  getSubscribeStatus,
  unsubscribeBatch,
  updateSubscribeEnabled,
} from '~/api/subscribe'
import { useUrlListState } from '~/features/_shared/hooks/use-url-list-state'
import { useI18n } from '~/i18n'
import { adminQueryKeys } from '~/query/keys'
import { confirmDialog } from '~/ui/feedback/confirm'
import { PageHeader } from '~/ui/layout/page-layout'
import { Button } from '~/ui/primitives/button'
import { Scroll } from '~/ui/primitives/scroll'
import { FormSwitch } from '~/ui/primitives/switch'

import { pageSize, subscribeQueryKey } from '../constants'
import { buildUnsubscribeRequest } from '../utils/delete-scope'
import { StatCard } from './StatCard'
import { SubscribeEmptyState } from './SubscribeEmptyState'
import { SubscriberRow } from './SubscriberRow'
import { SubscriberSkeletonList } from './SubscriberSkeletonList'
import { SubscribeTabRow } from './SubscribeTabRow'

interface SubscribeListState {
  page: number
  search: string
}

function readPage(value: string | null) {
  const parsed = Number(value)
  return Number.isInteger(parsed) && parsed > 1 ? parsed : 1
}

export function SubscribeRouteViewContent() {
  const { format, t } = useI18n()
  const queryClient = useQueryClient()
  const urlStateOptions = useMemo(
    () => ({
      read: (searchParams: URLSearchParams): SubscribeListState => ({
        page: readPage(searchParams.get('page')),
        search: searchParams.get('q') ?? '',
      }),
      write: (state: SubscribeListState) => {
        const nextParams = new URLSearchParams()
        if (state.search) nextParams.set('q', state.search)
        if (state.page > 1) nextParams.set('page', String(state.page))
        return nextParams
      },
    }),
    [],
  )
  const [listState, setListState] = useUrlListState(urlStateOptions)
  const { page, search: appliedSearch } = listState
  const [searchQuery, setSearchQuery] = useState(appliedSearch)
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set())
  const [allMatching, setAllMatching] = useState(false)
  const setPage = (next: number | ((current: number) => number)) =>
    setListState((current) => ({
      ...current,
      page: typeof next === 'function' ? next(current.page) : next,
    }))

  useEffect(() => {
    const timer = window.setTimeout(() => {
      const next = searchQuery.trim()
      setListState((current) =>
        current.search === next ? current : { page: 1, search: next },
      )
    }, 300)
    return () => window.clearTimeout(timer)
  }, [searchQuery, setListState])

  const previousSearchRef = useRef(appliedSearch)
  useEffect(() => {
    if (previousSearchRef.current === appliedSearch) return
    previousSearchRef.current = appliedSearch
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

  const header = (
    <PageHeader
      actions={[
        {
          icon: RefreshCw,
          iconOnly: true,
          kind: 'button',
          label: t('subscribe.refreshAria'),
          onClick: () => void invalidateSubscribe(),
        },
      ]}
      count={format.number(totalCount)}
    />
  )

  return (
    <section className="flex h-full min-h-0 flex-col bg-background">
      {header}

      <div className="grid shrink-0 grid-cols-1 gap-4 border-b border-border p-4 sm:grid-cols-3">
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
        <div className="rounded border border-border bg-surface-card p-4">
          <FormSwitch
            checked={subscribeEnabled}
            disabled={toggleMutation.isPending}
            label={t('subscribe.toggle.label')}
            description={t('subscribe.toggle.description')}
            onCheckedChange={(checked) => toggleMutation.mutate(checked)}
          />
        </div>
      </div>

      <SubscribeTabRow
        appliedSearch={appliedSearch}
        canSelectAllMatching={canSelectAllMatching}
        deletePending={deleteMutation.isPending}
        isAllSelected={isAllSelected}
        onClearSelection={clearSelection}
        onDeleteSelected={() => void deleteSelected()}
        onSearchChange={setSearchQuery}
        onSelectAllMatching={() => setAllMatching(true)}
        onToggleSelectAll={toggleSelectAll}
        search={searchQuery}
        selectedCount={selectedCount}
        totalCount={totalCount}
      />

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
        <div className="flex shrink-0 items-center justify-end gap-2 border-t border-border px-4 py-2 text-sm text-fg-subtle">
          <Button
            className="h-8"
            disabled={!pagination.hasPrevPage}
            onClick={() => setPage((current) => Math.max(1, current - 1))}
            type="button"
            variant="subtle"
          >
            {t('common.pagination.previousPage')}
          </Button>
          <span className="tabular-nums">
            {pagination.currentPage} / {pagination.totalPage}
          </span>
          <Button
            className="h-8"
            disabled={!pagination.hasNextPage}
            onClick={() =>
              setPage((current) => Math.min(pagination.totalPage, current + 1))
            }
            type="button"
            variant="subtle"
          >
            {t('common.pagination.nextPage')}
          </Button>
        </div>
      ) : null}
    </section>
  )
}
