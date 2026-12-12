import { Plus, RefreshCcw, SearchCheck, UserRound } from 'lucide-react'
import { useMemo, useRef, useState } from 'react'

import { useI18n } from '~/i18n'
import type { LinkModel } from '~/models/link'
import { LinkState } from '~/models/link'
import { FocusScope } from '~/ui/focus-scope'
import type { HeaderAction } from '~/ui/layout/page-layout'
import { PageHeader } from '~/ui/layout/page-layout'
import { PageTabRow } from '~/ui/layout/page-tab-row'
import { EmptyState } from '~/ui/patterns/EmptyState'
import { useListKeyboard } from '~/ui/list-actions'
import { TabList } from '~/ui/patterns/TabList'
import { Button } from '~/ui/primitives/button'

import { stateTabs } from '../constants'
import { useFriendBatchActions } from '../hooks/use-friend-batch-actions'
import { useFriendMutations } from '../hooks/use-friend-mutations'
import { useFriendsList } from '../hooks/use-friends-list'
import type { HealthMap } from '../types/friends'
import { presentAuditReason } from './AuditReasonModal'
import { buildFriendActions } from './buildFriendActions'
import { presentFriendEditor } from './FriendEditorModal'
import { FriendsSelectionBar } from './FriendsSelectionBar'
import { FriendsPagination, FriendsTable } from './FriendsTable'

const FOCUS_SCOPE_ID = 'friends-list'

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

  const selectionClearRef = useRef<(() => void) | null>(null)
  const batch = useFriendBatchActions({
    onSettled: () => selectionClearRef.current?.(),
  })

  const {
    auditPassMutation,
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

  const openAuditReason = async (targets: LinkModel[], initial?: LinkState) => {
    if (targets.length === 0) return
    const ok = await presentAuditReason(targets, initial)
    if (!ok) return
    selectionClearRef.current?.()
    await invalidateFriends()
  }

  const openEditor = async (link: LinkModel | null) => {
    const ok = await presentFriendEditor(link)
    if (ok) await invalidateFriends()
  }

  const actions = buildFriendActions(
    {
      approve: (link) => auditPassMutation.mutate(link.id),
      changeState: (link) => void openAuditReason([link], link.state),
      edit: (link) => void openEditor(link),
      reject: (link) => void openAuditReason([link], LinkState.Reject),
      rejectSilently: (link) => batch.rejectSilently([link]),
      remove: (link) => batch.remove([link]),
    },
    t,
  )

  const { selection } = useListKeyboard<LinkModel>({
    actions,
    getId: (link) => link.id,
    items: links,
    resetOn: [state, page],
    scopeId: FOCUS_SCOPE_ID,
  })
  selectionClearRef.current = selection.clear
  const selectedTargets = () => selection.getSelectedTargets()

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
    <FocusScope
      className="outline-hidden flex h-full min-h-0 flex-col bg-background"
      id={FOCUS_SCOPE_ID}
    >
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
          <PageTabRow
            trailing={
              selection.size > 0 ? (
                <FriendsSelectionBar
                  count={selection.size}
                  disabled={batch.isPending}
                  onApprove={() => void batch.approve(selectedTargets())}
                  onChangeState={() =>
                    void openAuditReason(selectedTargets(), state)
                  }
                  onClear={selection.clear}
                  onReject={() =>
                    void openAuditReason(selectedTargets(), LinkState.Reject)
                  }
                  onRejectSilently={() =>
                    batch.rejectSilently(selectedTargets())
                  }
                  onRemove={() => void batch.remove(selectedTargets())}
                  pendingTab={state === LinkState.Audit}
                />
              ) : null
            }
          >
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
            onReject={(link) => void openAuditReason([link], LinkState.Reject)}
            selection={selection}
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
    </FocusScope>
  )
}
