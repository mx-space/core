import { Plus, RefreshCcw, SearchCheck, UserRound } from 'lucide-react'
import { useMemo, useState } from 'react'

import { useI18n } from '~/i18n'
import type { LinkModel } from '~/models/link'
import { LinkState } from '~/models/link'
import { confirmDialog } from '~/ui/feedback/confirm'
import type { HeaderAction } from '~/ui/layout/page-layout'
import { PageHeader } from '~/ui/layout/page-layout'
import { PageTabRow } from '~/ui/layout/page-tab-row'
import { EmptyState } from '~/ui/patterns/EmptyState'
import { TabList } from '~/ui/patterns/TabList'
import { Button } from '~/ui/primitives/button'

import { stateTabs } from '../constants'
import { useFriendMutations } from '../hooks/use-friend-mutations'
import { useFriendsList } from '../hooks/use-friends-list'
import type { HealthMap } from '../types/friends'
import { presentAuditReason } from './AuditReasonModal'
import { buildFriendActions } from './buildFriendActions'
import { presentFriendEditor } from './FriendEditorModal'
import { FriendsPagination, FriendsTable } from './FriendsTable'

export function FriendsRouteViewContent() {
  const { format, t } = useI18n()
  const [health, setHealth] = useState<HealthMap>({})
  const {
    counts,
    links,
    linksQuery,
    page,
    pagination,
    setPage,
    setState,
    state,
  } = useFriendsList()

  const {
    auditPassMutation,
    deleteMutation,
    healthMutation,
    invalidateFriends,
    migrateMutation,
  } = useFriendMutations({
    onHealthResult: (result) => {
      setHealth(
        Object.fromEntries(
          Object.entries(result).map(([key, value]) => [
            key.toLowerCase(),
            value,
          ]),
        ),
      )
    },
  })

  const openAuditReason = async (link: LinkModel, initial?: LinkState) => {
    const ok = await presentAuditReason(link, initial)
    if (ok) await invalidateFriends()
  }

  const openEditor = async (link: LinkModel | null) => {
    const ok = await presentFriendEditor(link)
    if (ok) await invalidateFriends()
  }

  const actions = buildFriendActions(
    {
      approve: (link) => auditPassMutation.mutate(link.id),
      edit: (link) => void openEditor(link),
      reject: (link) => void openAuditReason(link, LinkState.Reject),
      remove: async (link) => {
        const ok = await confirmDialog({
          confirmText: t('friends.row.remove'),
          description: link.name,
          destructive: true,
          title: t('friends.row.remove'),
        })
        if (ok) deleteMutation.mutate(link.id)
      },
    },
    t,
  )

  const tabs = useMemo(
    () =>
      stateTabs.map((tab) => ({
        count: counts?.[tab.countKey],
        key: String(tab.value),
        label: t(tab.labelKey),
      })),
    [counts, t],
  )

  const total = counts
    ? stateTabs.reduce((sum, tab) => sum + (counts[tab.countKey] ?? 0), 0)
    : undefined
  const datasetEmpty = total === 0

  const headerActions: HeaderAction[] = [
    {
      disabled: healthMutation.isPending,
      icon: SearchCheck,
      iconOnly: true,
      kind: 'button',
      label: t('friends.actions.checkHealthLabel'),
      onClick: () => healthMutation.mutate(),
    },
    {
      disabled: migrateMutation.isPending,
      icon: RefreshCcw,
      iconOnly: true,
      kind: 'button',
      label: t('friends.actions.migrateAvatarsLabel'),
      onClick: () => migrateMutation.mutate(),
    },
    {
      icon: Plus,
      kind: 'button',
      label: t('friends.list.create'),
      onClick: () => void openEditor(null),
      primary: true,
    },
  ]

  return (
    <section className="flex h-full min-h-0 flex-col bg-background">
      <PageHeader
        actions={headerActions}
        count={total != null ? format.number(total) : undefined}
      />

      {datasetEmpty ? (
        <div className="flex flex-1 items-center justify-center p-6">
          <EmptyState
            action={
              <Button
                onClick={() => void openEditor(null)}
                type="button"
                variant="subtle"
              >
                <Plus aria-hidden="true" className="size-3.5" />
                {t('friends.list.create')}
              </Button>
            }
            className="max-w-sm"
            icon={UserRound}
            title={t('friends.empty')}
          />
        </div>
      ) : (
        <>
          <PageTabRow>
            <div className="flex h-10 min-w-0 flex-1 items-stretch">
              <TabList
                activeKey={String(state)}
                ariaLabel={t('friends.title')}
                items={tabs}
                onSelect={(key) => setState(Number(key) as LinkState)}
                testidPrefix="friends-tab"
              />
            </div>
          </PageTabRow>

          <FriendsTable
            actions={actions}
            health={health}
            isLoading={linksQuery.isLoading}
            links={links}
            onApprove={(link) => auditPassMutation.mutate(link.id)}
            onReject={(link) => void openAuditReason(link, LinkState.Reject)}
          />

          {pagination && pagination.totalPages > 1 ? (
            <FriendsPagination
              onPageChange={setPage}
              page={page}
              totalPages={pagination.totalPages}
            />
          ) : null}
        </>
      )}
    </section>
  )
}
