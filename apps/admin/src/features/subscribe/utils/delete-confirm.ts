import type { TranslationKey, TranslationValues } from '~/i18n/types'
import type { ConfirmDialogOptions } from '~/ui/feedback/confirm'

type Translate = (key: TranslationKey, values?: TranslationValues) => string

export const deleteEveryoneConfirmText = 'delete-all'

export function buildDeleteConfirm(
  t: Translate,
  input: {
    allMatching: boolean
    count: number
    overallTotal?: number
    search: string
  },
): ConfirmDialogOptions {
  const { count, overallTotal } = input
  const search = input.search.trim()
  const deletesEveryone =
    (input.allMatching && !search) ||
    (overallTotal != null && count >= overallTotal)
  const remaining = overallTotal == null ? 0 : overallTotal - count
  const scope = search
    ? t('subscribe.confirm.deleteMatchingDescription', { count, search })
    : t('subscribe.confirm.deleteDescription', { count })

  return {
    confirmText: t('subscribe.list.batchDelete'),
    description:
      remaining > 0
        ? `${scope} ${t('subscribe.confirm.remaining', { count: remaining })}`
        : scope,
    destructive: true,
    requireText: deletesEveryone ? deleteEveryoneConfirmText : undefined,
    title: t('subscribe.confirm.deleteTitle', { count }),
  }
}
