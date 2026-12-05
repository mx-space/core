import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Mail, MailX, RefreshCw, Users } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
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
import { useSubscriberSelection } from '../hooks/use-subscriber-selection'
import { buildDeleteConfirm } from '../utils/delete-confirm'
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

  const overallQuery = useQuery({
    enabled: Boolean(appliedSearch),
    queryFn: () => getSubscribers({ page: 1, size: 1 }),
    queryKey: adminQueryKeys.subscribe.list({ page: 1, search: '', size: 1 }),
  })

  const subscribers = listQuery.data?.data ?? []
  const pagination = listQuery.data?.pagination
  const totalCount = pagination?.total ?? 0
  const overallTotal = appliedSearch
    ? overallQuery.data?.pagination.total
    : pagination?.total
  const subscribeEnabled = Boolean(statusQuery.data?.enable)

  const selection = useSubscriberSelection({
    matchingCount: totalCount,
    pageSubscribers: subscribers,
    search: appliedSearch,
  })
  const { selectedCount } = selection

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
      selection.clear()
      await invalidateSubscribe()
    },
    onError: () => {
      toast.error(t('subscribe.toast.deleteFailed'))
    },
  })

  const deleteSelected = async () => {
    const request = selection.buildRequest()
    if (!request) return
    const ok = await confirmDialog(
      buildDeleteConfirm(t, {
        allMatching: selection.allMatching,
        count: selectedCount,
        overallTotal,
        search: appliedSearch,
      }),
    )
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
          value={overallTotal ?? '—'}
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
        canSelectAllMatching={selection.canSelectAllMatching}
        deletePending={deleteMutation.isPending}
        isAllSelected={selection.isAllSelected}
        onClearSelection={selection.clear}
        onDeleteSelected={() => void deleteSelected()}
        onSearchChange={setSearchQuery}
        onSelectAllMatching={selection.selectAllMatching}
        onToggleSelectAll={selection.toggleAll}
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
              onSelect={(checked) => selection.toggle(subscriber, checked)}
              selected={selection.isSelected(subscriber)}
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
