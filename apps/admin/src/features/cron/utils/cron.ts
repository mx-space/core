import type { TranslationKey, TranslationValues } from '~/i18n/types'

type Translator = (key: TranslationKey, values?: TranslationValues) => string

export function formatNullableDate(
  value: string | null | undefined,
  t: Translator,
) {
  if (!value) return t('cron.next.empty')

  return t('cron.next.value', { time: formatDateTime(value) })
}

export function formatDateTime(value: number | string) {
  return new Intl.DateTimeFormat('zh-CN', {
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).format(new Date(value))
}
