import { CronTaskType } from '~/api/cron-tasks'
import type { TranslationKey } from '~/i18n/types'
import { adminQueryKeys } from '~/query/keys'

export const definitionQueryKey = adminQueryKeys.cron.definitionRoot

export const definitionStaleTime = 60000

export const taskTypeLabelKeys: Record<CronTaskType, TranslationKey> = {
  [CronTaskType.CleanAccessRecord]: 'cron.taskType.cleanAccessRecord',
  [CronTaskType.CleanCommentUploads]: 'cron.taskType.cleanCommentUploads',
  [CronTaskType.CleanTempDirectory]: 'cron.taskType.cleanTempDirectory',
  [CronTaskType.DeleteExpiredJWT]: 'cron.taskType.deleteExpiredJWT',
  [CronTaskType.PushToBaiduSearch]: 'cron.taskType.pushToBaiduSearch',
  [CronTaskType.PushToBingSearch]: 'cron.taskType.pushToBingSearch',
  [CronTaskType.RebuildSearchIndex]: 'cron.taskType.rebuildSearchIndex',
  [CronTaskType.ResetIPAccess]: 'cron.taskType.resetIPAccess',
  [CronTaskType.ResetLikedOrReadArticleRecord]:
    'cron.taskType.resetLikedOrReadArticleRecord',
}
