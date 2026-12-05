import { Pencil, Plus, Trash2 } from 'lucide-react'

import { useI18n } from '~/i18n'
import type { SayModel } from '~/models/say'
import { CompactPagination } from '~/ui/data/compact-pagination'
import { confirmDialog } from '~/ui/feedback/confirm'
import { PageHeader } from '~/ui/layout/page-layout'
import type { ListAction } from '~/ui/list-actions'
import { Scroll } from '~/ui/primitives/scroll'

import { saysPageSize } from '../constants'
import { useSayMutations } from '../hooks/use-say-mutations'
import { useSaysList } from '../hooks/use-says-list'
import { presentSayEditor } from './SayEditorModal'
import { SayEmptyState } from './SayEmptyState'
import { SayListItem } from './SayListItem'
import { SayListSkeleton } from './SayListSkeleton'

export function SaysRouteViewContent() {
  const { t } = useI18n()
  const { page, pagination, says, saysQuery, setPage } = useSaysList()
  const { deleteMutation, invalidateSays } = useSayMutations()

  const openEditor = async (say: SayModel | null) => {
    const ok = await presentSayEditor(say)
    if (ok) {
      await invalidateSays()
    }
  }

  const actions: ListAction<SayModel>[] = [
    {
      icon: Pencil,
      key: 'edit',
      label: t('says.actions.edit'),
      run: ([say]) => void openEditor(say),
    },
    {
      danger: true,
      icon: Trash2,
      key: 'delete',
      label: t('says.actions.delete'),
      run: async ([say]) => {
        const ok = await confirmDialog({
          confirmText: t('says.actions.delete'),
          destructive: true,
          title: t('says.actions.delete'),
        })
        if (ok) deleteMutation.mutate(say.id)
      },
    },
  ]

  return (
    <section className="flex h-full min-h-0 flex-col bg-background">
      <PageHeader
        actions={[
          {
            icon: Plus,
            kind: 'button',
            label: t('says.action.new'),
            onClick: () => void openEditor(null),
            primary: true,
          },
        ]}
        count={pagination?.total}
      />

      <Scroll className="flex-1">
        {saysQuery.isLoading && says.length === 0 ? (
          <SayListSkeleton />
        ) : says.length === 0 ? (
          <SayEmptyState onCreate={() => void openEditor(null)} />
        ) : (
          <div className="mx-auto max-w-5xl">
            {says.map((say) => (
              <SayListItem actions={actions} key={say.id} say={say} />
            ))}
          </div>
        )}
      </Scroll>

      {pagination && pagination.totalPages > 1 ? (
        <div className="flex shrink-0 justify-center border-t border-border px-4 py-3">
          <CompactPagination
            onPageChange={setPage}
            onPageSizeChange={() => undefined}
            page={page}
            pageCount={pagination.totalPages}
            pageSize={saysPageSize}
            pageSizes={[saysPageSize]}
          />
        </div>
      ) : null}
    </section>
  )
}
