import { useMutation, useQueryClient } from '@tanstack/react-query'
import { ExternalLink, Pencil, Plus, RefreshCw, Trash2 } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router'
import { toast } from 'sonner'

import { getPages } from '~/api/pages'
import { WEB_URL } from '~/constants/env'
import { useCollectionListQuery, useEntityList } from '~/data/resource/hooks'
import { pages } from '~/data/resources/page'
import {
  removePage,
  reorderPagesOptimistic,
} from '~/data/resources/page.mutations'
import { useI18n } from '~/i18n'
import type { PageModel } from '~/models/page'
import { adminQueryKeys } from '~/query/keys'
import { confirmDialog } from '~/ui/feedback/confirm'
import { PageHeader } from '~/ui/layout/page-layout'
import type { ListAction } from '~/ui/list-actions'
import { Scroll } from '~/ui/primitives/scroll'

import { pagesQueryKey } from '../constants'
import { getErrorMessage } from '../utils/errors'
import { reorderList } from '../utils/reorder-list'
import { PageRow } from './PageRow'
import { PagesEmpty } from './PagesEmpty'
import { PagesError } from './PagesError'
import { PagesSkeleton } from './PagesSkeleton'

const pagesListQueryKey = adminQueryKeys.pages.list({ page: 1, size: 100 })

export function PagesRouteViewContent() {
  const { t } = useI18n()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const [draggingId, setDraggingId] = useState('')

  const pagesQuery = useCollectionListQuery(pages, {
    queryFn: () => getPages({ page: 1, size: 100 }),
    queryKey: pagesListQueryKey,
    toPage: (result) => ({
      items: result.data,
      pagination: result.pagination,
    }),
  })
  const pagesList = useEntityList(pages, pagesListQueryKey)
  const orderedPages = useMemo(
    () => [...pagesList.items].sort((a, b) => (b.order ?? 0) - (a.order ?? 0)),
    [pagesList.items],
  )

  const deleteMutation = useMutation({
    mutationFn: removePage,
    onError: (error: unknown) =>
      toast.error(getErrorMessage(error, t('pages.toast.deleteFailed'))),
    onSuccess: async () => {
      toast.success(t('pages.toast.deleted'))
      await queryClient.invalidateQueries({ queryKey: pagesQueryKey })
    },
  })

  const reorderMutation = useMutation({
    mutationFn: reorderPagesOptimistic,
    onError: (error: unknown) =>
      toast.error(getErrorMessage(error, t('pages.toast.reorderFailed'))),
    onSuccess: async () => {
      toast.success(t('pages.toast.reorderSaved'))
      await queryClient.invalidateQueries({ queryKey: pagesQueryKey })
    },
  })

  const commitReorder = (nextPages: PageModel[]) => {
    const seq = [...nextPages]
      .reverse()
      .map((page, index) => ({ id: page.id, order: index + 1 }))
    reorderMutation.mutate(seq)
  }

  const handleDelete = async (page: PageModel) => {
    const confirmed = await confirmDialog({
      destructive: true,
      title: t('pages.confirmDelete', {
        title: page.title || t('pages.row.untitled'),
      }),
    })
    if (!confirmed) return
    deleteMutation.mutate(page.id)
  }

  const actions: ListAction<PageModel>[] = [
    {
      icon: Pencil,
      key: 'edit',
      label: t('pages.action.editPage'),
      run: ([page]) =>
        navigate(`/pages/edit?id=${encodeURIComponent(page.id)}`),
    },
    {
      icon: ExternalLink,
      key: 'open-external',
      label: t('pages.action.openPage'),
      run: ([page]) => {
        window.open(`${WEB_URL}/${page.slug}`, '_blank', 'noopener,noreferrer')
      },
    },
    {
      available: () => !deleteMutation.isPending,
      danger: true,
      icon: Trash2,
      key: 'delete',
      label: t('pages.action.deletePage'),
      run: ([page]) => void handleDelete(page),
    },
  ]

  return (
    <section className="flex h-full min-h-0 flex-col bg-background">
      <PageHeader
        actions={[
          {
            disabled: pagesQuery.isFetching,
            icon: RefreshCw,
            iconOnly: true,
            kind: 'button',
            label: t('pages.list.refreshAria'),
            onClick: () => void pagesQuery.refetch(),
          },
          {
            icon: Plus,
            kind: 'button',
            label: t('pages.action.newPage'),
            onClick: () => navigate('/pages/edit'),
            primary: true,
          },
        ]}
        count={pagesList.pagination?.total}
      />

      <Scroll className="min-h-0 flex-1">
        {pagesQuery.isLoading && orderedPages.length === 0 ? (
          <PagesSkeleton />
        ) : pagesQuery.isError ? (
          <PagesError onRetry={() => void pagesQuery.refetch()} />
        ) : orderedPages.length === 0 ? (
          <PagesEmpty />
        ) : (
          <div className="divide-y divide-border">
            {orderedPages.map((page, index) => (
              <PageRow
                actions={actions}
                dragging={draggingId === page.id}
                index={index}
                key={page.id}
                onDragEnd={() => setDraggingId('')}
                onDragOver={(event) => event.preventDefault()}
                onDragStart={(event) => {
                  setDraggingId(page.id)
                  event.dataTransfer.effectAllowed = 'move'
                  event.dataTransfer.setData('text/plain', page.id)
                }}
                onDrop={(event) => {
                  event.preventDefault()
                  const sourceId =
                    event.dataTransfer.getData('text/plain') || draggingId
                  if (!sourceId || sourceId === page.id) return
                  const sourceIndex = orderedPages.findIndex(
                    (item) => item.id === sourceId,
                  )
                  if (sourceIndex < 0) return
                  commitReorder(reorderList(orderedPages, sourceIndex, index))
                }}
                page={page}
                reordering={reorderMutation.isPending}
              />
            ))}
          </div>
        )}
      </Scroll>

      <div className="flex h-11 shrink-0 items-center justify-between border-t border-border px-4 text-xs text-fg-subtle">
        <span>{t('pages.footer.count', { count: orderedPages.length })}</span>
        {reorderMutation.isPending ? (
          <span>{t('pages.footer.reorderSaving')}</span>
        ) : null}
      </div>
    </section>
  )
}
