import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useNavigate } from 'react-router'
import { toast } from 'sonner'

import { runCronTask } from '~/api/cron-tasks'
import { useI18n } from '~/i18n'

import { definitionQueryKey } from '../constants'

export function useCronMutations() {
  const { t } = useI18n()
  const queryClient = useQueryClient()
  const navigate = useNavigate()

  const refreshAll = async () => {
    await queryClient.invalidateQueries({ queryKey: definitionQueryKey })
  }

  const run = useMutation({
    mutationFn: runCronTask,
    onError: () => toast.error(t('cron.toast.createFailed')),
    onSuccess: (result, type) => {
      if (result.created) toast.success(t('cron.toast.created'))
      else toast.info(t('cron.toast.createDuplicate'))
      if (!result.taskId) return
      const params = new URLSearchParams({ scope: 'cron', type })
      navigate(`/tasks/${encodeURIComponent(result.taskId)}?${params}`)
    },
  })

  return { refreshAll, run }
}
