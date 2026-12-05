import { useMutation } from '@tanstack/react-query'
import { useNavigate } from 'react-router'
import { toast } from 'sonner'

import { useI18n } from '~/i18n'

import { usePendingAiTasks } from '../../hooks/use-pending-ai-tasks'
import { getErrorMessage } from '../../utils/ai'
import type { ArticleGroupedConfig } from './types'

type GenerateInput = Parameters<
  ArticleGroupedConfig<unknown>['generate']['runTask']
>[0]

export function useArticleGeneration(options: {
  refId: string | undefined
  runTask: ArticleGroupedConfig<unknown>['generate']['runTask']
  invalidate: () => Promise<void>
}) {
  const { t } = useI18n()
  const navigate = useNavigate()
  const pendingTasks = usePendingAiTasks({
    onSettled: options.invalidate,
    scope: options.refId,
  })

  const mutation = useMutation({
    mutationFn: (input: GenerateInput) => options.runTask(input),
    onError: (error: unknown) =>
      toast.error(getErrorMessage(error, t('ai.toast.taskCreateFailed'))),
    onSuccess: async (result, input) => {
      if (result.taskId) pendingTasks.track(result.taskId, input.refId)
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
      await options.invalidate()
    },
  })

  return {
    dismiss: pendingTasks.dismiss,
    generate: mutation.mutateAsync,
    pending: pendingTasks.pending,
  }
}
