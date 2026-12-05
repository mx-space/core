import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useMemo, useState } from 'react'
import { useNavigate, useParams } from 'react-router'
import { toast } from 'sonner'

import type { ArticleInfo } from '~/api/ai'
import { useDocumentTitle } from '~/hooks/use-document-title'
import { useI18n } from '~/i18n'
import { adminQueryKeys } from '~/query/keys'
import { confirmDialog } from '~/ui/feedback/confirm'
import { ContentLayout, ContentLayoutSlot } from '~/ui/layout/content-layout'

import { useAiDefaultLangs } from '../../hooks/use-ai-default-langs'
import { usePendingAiTasks } from '../../hooks/use-pending-ai-tasks'
import { getErrorMessage } from '../../utils/ai'
import { useArticleGroupedRouteContext } from './article-grouped-route-context'
import { ArticleDetailEmptyState } from './ArticleDetailEmptyState'
import { ArticleDetailPane } from './ArticleDetailPane'
import { ArticleEditPanel } from './ArticleEditPanel'
import { presentGeneratePrompt } from './GeneratePromptModal'
import { PendingTaskCards } from './PendingTaskCards'
import { useItemActions } from './useItemActions'

const EDIT_SPLIT_MIN_WIDTH = 800

export function ArticleGroupedDetailRoute<TItem>() {
  const { id } = useParams<{ id: string }>()
  const { t } = useI18n()
  const queryClient = useQueryClient()
  const ctx = useArticleGroupedRouteContext<TItem>()
  const { config } = ctx
  const defaultLangs = useAiDefaultLangs(config.generate.defaultLangsOptionKey)

  const navigate = useNavigate()
  const [editingItemId, setEditingItemId] = useState<string | null>(null)
  const pendingTasks = usePendingAiTasks({ onSettled: ctx.invalidate })

  const detailQuery = useQuery({
    enabled: Boolean(id),
    queryFn: () => config.getItemsByRef(id!),
    queryKey: adminQueryKeys.ai.groupedByRef({
      group: config.groupedQueryKey,
      id: id ?? '',
    }),
  })

  const detailArticle: ArticleInfo | null = useMemo(() => {
    if (!id) return null
    // Try list cache first to avoid loading flash.
    const listEntries = queryClient.getQueriesData<{
      pages?: Array<{
        data: Array<{ article: ArticleInfo }>
      }>
    }>({
      queryKey: adminQueryKeys.ai.groupedListRoot(config.groupedQueryKey),
    })
    for (const [, data] of listEntries) {
      const pages = data?.pages
      if (!pages) continue
      for (const page of pages) {
        const hit = page.data.find((g) => g.article.id === id)
        if (hit) return hit.article
      }
    }
    const detail = detailQuery.data?.article
    if (detail) {
      return {
        id,
        title: detail.document.title,
        type: detail.type,
      }
    }
    return null
  }, [config.groupedQueryKey, detailQuery.data, id, queryClient])

  const detailItems: TItem[] = detailQuery.data?.items ?? []

  useDocumentTitle(detailArticle?.title)

  const deleteMutation = useMutation({
    mutationFn: config.deleteItem,
    onError: (error: unknown) =>
      toast.error(getErrorMessage(error, t('ai.toast.deleteFailed'))),
    onSuccess: async () => {
      toast.success(t('ai.toast.deleted'))
      await ctx.invalidate()
    },
  })

  const updateMutation = useMutation({
    mutationFn: ({ id: itemId, next }: { id: string; next: TItem }) =>
      config.updateItem(itemId, next),
    onError: (error: unknown) =>
      toast.error(getErrorMessage(error, t('ai.toast.saveFailed'))),
    onSuccess: async () => {
      toast.success(t('ai.toast.saved'))
      setEditingItemId(null)
      await ctx.invalidate()
    },
  })

  const generateMutation = useMutation({
    mutationFn: (input: { refId: string; langs?: string[]; force?: boolean }) =>
      config.generate.runTask(input),
    onError: (error: unknown) =>
      toast.error(getErrorMessage(error, t('ai.toast.taskCreateFailed'))),
    onSuccess: (result) => {
      if (result.taskId) pendingTasks.track(result.taskId)
      toast.success(
        result.created ? t('ai.toast.taskCreated') : t('ai.toast.taskExists'),
        result.taskId
          ? {
              action: {
                label: t('ai.pending.viewTask'),
                onClick: () =>
                  navigate(`/tasks/${encodeURIComponent(result.taskId)}`),
              },
            }
          : undefined,
      )
    },
  })

  const extraActionMutation = useMutation({
    mutationFn: async (input: {
      item: TItem
      run: (item: TItem) => Promise<unknown>
    }) => input.run(input.item),
    onError: (error: unknown) =>
      toast.error(getErrorMessage(error, t('ai.toast.taskCreateFailed'))),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: adminQueryKeys.ai.root })
    },
  })

  const confirmAndDelete = async (item: TItem) => {
    const ok = await confirmDialog({
      destructive: true,
      title: t(config.itemDeleteConfirmKey, { kind: t(config.kindKey) }),
    })
    if (!ok) return
    deleteMutation.mutate(config.getId(item))
  }

  const handleGenerate = async () => {
    if (!id) return
    const result = await presentGeneratePrompt({
      defaultLangs,
      inlineEmpty: t(config.inlineEmptyKey, { kind: t(config.kindKey) }),
      langLabel: t('ai.generate.langsLabel'),
      promptForLang: Boolean(config.generate.promptForLang),
      title: t(config.generate.labelKey),
    })
    if (!result) return
    await generateMutation.mutateAsync({
      force: result.force,
      langs: result.langs,
      refId: id,
    })
  }

  const { keyboardActions, buildMenu } = useItemActions<TItem>({
    config,
    onEdit: (item) => setEditingItemId(config.getId(item)),
    onDelete: (item) => void confirmAndDelete(item),
    onExtraAction: (item, run) => extraActionMutation.mutate({ item, run }),
  })

  const editingItem: TItem | null = useMemo(() => {
    if (!editingItemId) return null
    return (
      detailItems.find((item) => config.getId(item) === editingItemId) ?? null
    )
  }, [detailItems, editingItemId, config])

  const closeEditPanel = () => setEditingItemId(null)

  if (!id || !detailArticle) {
    return (
      <ArticleDetailEmptyState
        description={t(config.detailEmptyDescriptionKey)}
        title={t(config.detailEmptyTitleKey)}
      />
    )
  }

  return (
    <ContentLayout
      asideDefaultSize="70%"
      asideMaxSize="85%"
      asideMinSize="480px"
      asideMobileTitle={t(config.editTitleKey)}
      className="h-full"
      compactAtWidth={EDIT_SPLIT_MIN_WIDTH}
      mainMinSize="280px"
      onCloseAside={closeEditPanel}
      open={Boolean(editingItem)}
    >
      <ArticleDetailPane<TItem>
        article={detailArticle}
        buildMenu={buildMenu}
        config={config}
        isLoading={detailQuery.isLoading}
        items={detailItems}
        keyboardActions={keyboardActions}
        onBack={ctx.onBack}
        pendingSlot={
          <PendingTaskCards
            onDismiss={pendingTasks.dismiss}
            tasks={pendingTasks.pending}
          />
        }
        onDelete={(item) => void confirmAndDelete(item)}
        onEdit={(item) => setEditingItemId(config.getId(item))}
        onGenerate={() => void handleGenerate()}
        onItemFocus={(item) => {
          if (editingItemId !== null) {
            setEditingItemId(config.getId(item))
          }
        }}
      />
      <ContentLayoutSlot active={Boolean(editingItem)} id="ai-article-edit">
        {editingItem ? (
          <ArticleEditPanel<TItem>
            config={config}
            editingItem={editingItem}
            onClose={closeEditPanel}
            onUpdate={async (next) => {
              await updateMutation.mutateAsync({
                id: config.getId(next),
                next,
              })
            }}
            updateSubmitting={updateMutation.isPending}
          />
        ) : null}
      </ContentLayoutSlot>
    </ContentLayout>
  )
}

export default ArticleGroupedDetailRoute
