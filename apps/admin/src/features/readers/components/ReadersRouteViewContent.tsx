import { useQuery } from '@tanstack/react-query'
import { RefreshCw, Users } from 'lucide-react'
import { useCallback, useMemo } from 'react'
import type { NavigateOptions } from 'react-router'
import { useNavigate, useParams } from 'react-router'

import { getOwner } from '~/api/options'
import type { ReaderModel } from '~/api/readers'
import { useI18n } from '~/i18n'
import { adminQueryKeys } from '~/query/keys'
import { MasterDetailShell } from '~/ui/layout/master-detail-shell'
import { EmptyState } from '~/ui/patterns/EmptyState'
import { Button } from '~/ui/primitives/button'

import { useReaderMutations } from '../hooks/useReaderMutations'
import { useReadersList } from '../hooks/useReadersList'
import { useReaderStats } from '../hooks/useReaderStats'
import { buildReaderActions, readerCommentsPath } from './buildReaderActions'
import { presentBanReaderModal } from './modals/BanReaderModal'
import { ReadersOverview } from './ReaderDetailEmpty'
import { ReadersRouteContext } from './readers-route-context'
import { ReadersListPanel } from './ReadersListPanel'
import { ReadersPageHeader } from './ReadersPageHeader'
import { ReadersTabRow } from './ReadersTabRow'

export function ReadersRouteViewContent() {
  const { t } = useI18n()
  const navigate = useNavigate()
  const params = useParams<{ id?: string }>()
  const detailId = params.id ?? null

  const list = useReadersList()
  const statsQuery = useReaderStats()
  const mutations = useReaderMutations()

  const ownerQuery = useQuery({
    queryFn: getOwner,
    queryKey: adminQueryKeys.shell.owner(),
    retry: false,
  })
  const currentUserId = ownerQuery.data?.id ?? null

  const buildListPath = useCallback(() => {
    return `/readers${list.listQueryString ? `?${list.listQueryString}` : ''}`
  }, [list.listQueryString])

  const handleSelect = useCallback(
    (reader: ReaderModel, options?: NavigateOptions) => {
      navigate(
        `/readers/${reader.id}${list.listQueryString ? `?${list.listQueryString}` : ''}`,
        options,
      )
    },
    [list.listQueryString, navigate],
  )

  const closeDetail = useCallback(() => {
    navigate(buildListPath())
  }, [buildListPath, navigate])

  const actions = useMemo(
    () =>
      buildReaderActions(
        {
          ban: async (reader) => {
            const reason = await presentBanReaderModal(reader)
            if (reason === undefined) return
            mutations.banReader.mutate({
              id: reader.id,
              reason: reason || undefined,
            })
          },
          currentUserId,
          openComments: (reader) => {
            if (reader.email) navigate(readerCommentsPath(reader.email))
          },
          unban: (reader) => mutations.unbanReader.mutate(reader.id),
        },
        t,
      ),
    [currentUserId, mutations.banReader, mutations.unbanReader, navigate, t],
  )

  const ctxValue = useMemo(
    () => ({
      currentUserId,
      mutations,
      onBack: closeDetail,
    }),
    [currentUserId, mutations, closeDetail],
  )

  const refresh = () => {
    list.refetch()
    void statsQuery.refetch()
  }

  const hasFilters =
    list.search.trim().length > 0 ||
    list.role !== 'all' ||
    list.membershipStatus !== 'all'
  const datasetEmpty =
    !hasFilters &&
    !list.isLoading &&
    list.readers.length === 0 &&
    statsQuery.data?.all === 0

  return (
    <ReadersRouteContext.Provider value={ctxValue}>
      <MasterDetailShell
        defaultSize={340}
        empty={
          datasetEmpty ? (
            <div className="flex h-full items-center justify-center p-6">
              <EmptyState
                action={
                  <Button onClick={refresh} type="button" variant="subtle">
                    <RefreshCw aria-hidden="true" className="size-3.5" />
                    {t('readers.refresh')}
                  </Button>
                }
                className="max-w-sm"
                icon={Users}
                title={t('readers.empty.title')}
              />
            </div>
          ) : undefined
        }
        emptyDetail={
          <ReadersOverview
            onOpen={handleSelect}
            readers={list.readers}
            stats={statsQuery.data}
          />
        }
        header={
          <>
            <ReadersPageHeader
              count={statsQuery.data?.all ?? list.pagination?.total}
              isFetching={list.isFetching}
              onRefresh={refresh}
            />
            {datasetEmpty ? null : (
              <ReadersTabRow
                membershipStatus={list.membershipStatus}
                onMembershipStatusChange={list.setMembershipStatus}
                onRoleChange={list.setRole}
                onSearchChange={list.setSearch}
                role={list.role}
                search={list.search}
                stats={statsQuery.data}
              />
            )}
          </>
        }
        list={
          <ReadersListPanel
            actions={actions}
            detailId={detailId}
            hasFilters={hasFilters}
            isLoading={list.isLoading}
            onPageChange={list.setPage}
            onSelect={handleSelect}
            page={list.page}
            pagination={list.pagination}
            readers={list.readers}
            resetKey={`${list.role}:${list.membershipStatus}:${list.search}`}
          />
        }
        maxSize={520}
        minSize={280}
      />
    </ReadersRouteContext.Provider>
  )
}
