import { canonicalizeLanguageTag, isKnownLanguageTag } from '@mx-space/ai'

import type { AIInsights, AISummary, AITranslation } from '~/api/ai'
import { updateInsights, updateSummary, updateTranslation } from '~/api/ai'
import type { TranslationKey, TranslationValues } from '~/i18n/types'
import { fieldsDialog } from '~/ui/feedback/fields-dialog'

export { getErrorMessage } from '~/features/tasks/utils/tasks'

type Translator = (key: TranslationKey, values?: TranslationValues) => string

export function parseLangInput(raw: string): {
  langs: string[]
  invalid: string[]
} {
  const langs: string[] = []
  const invalid: string[] = []
  for (const segment of raw.split(/[,，]/)) {
    const token = segment.trim()
    if (!token) continue
    if (!isKnownLanguageTag(token)) {
      if (!invalid.includes(token)) invalid.push(token)
      continue
    }
    const lang = canonicalizeLanguageTag(token)!
    if (!langs.includes(lang)) langs.push(lang)
  }
  return { invalid, langs }
}

export async function editSummaryItem(item: AISummary, t: Translator) {
  const values = await fieldsDialog({
    fields: [
      {
        defaultValue: item.summary,
        label: t('ai.edit.summaryPrompt'),
        multiline: true,
        name: 'summary',
        required: true,
      },
    ],
    title: t('common.edit'),
  })
  if (!values) return { cancelled: true }

  return updateSummary(item.id, { summary: values.summary })
}

export async function editTranslationItem(item: AITranslation, t: Translator) {
  const isLexical = item.contentFormat === 'lexical'
  const values = await fieldsDialog({
    fields: [
      {
        defaultValue: item.title,
        label: t('ai.edit.titlePrompt'),
        name: 'title',
        required: true,
      },
      {
        defaultValue: item.subtitle ?? '',
        label: t('ai.edit.subtitlePrompt'),
        name: 'subtitle',
      },
      {
        defaultValue: item.summary ?? '',
        label: t('ai.edit.summaryOptionalPrompt'),
        multiline: true,
        name: 'summary',
      },
      isLexical
        ? {
            defaultValue: item.content ?? '',
            label: t('ai.edit.lexicalPrompt'),
            multiline: true,
            name: 'content',
          }
        : {
            defaultValue: item.text,
            label: t('ai.edit.textPrompt'),
            multiline: true,
            name: 'text',
            required: true,
          },
    ],
    title: t('common.edit'),
  })
  if (!values) return { cancelled: true }

  const subtitle = values.subtitle.trim() || undefined
  const summary = values.summary.trim() || undefined

  if (isLexical) {
    return updateTranslation(item.id, {
      content: values.content.trim() || undefined,
      subtitle,
      summary,
      title: values.title,
    })
  }

  return updateTranslation(item.id, {
    subtitle,
    summary,
    text: values.text,
    title: values.title,
  })
}

export async function editInsightsItem(item: AIInsights, t: Translator) {
  const values = await fieldsDialog({
    fields: [
      {
        defaultValue: item.content,
        label: t('ai.edit.insightsPrompt'),
        multiline: true,
        name: 'content',
        required: true,
      },
    ],
    title: t('common.edit'),
  })
  if (!values) return { cancelled: true }

  return updateInsights(item.id, { content: values.content })
}

// Every row the TTS management page can act on already has narration, so
// without `force` planTts reuses each unchanged chunk and the enqueue is a
// no-op.
export function buildTtsRegeneratePayload(row: {
  lang: string
  refId: string
}) {
  return { force: true, langs: [row.lang], refId: row.refId }
}

// An empty blockOrder is the pipeline's "not published yet" sentinel: the run
// was interrupted after committing some chunks but before finalize. Re-running
// without `force` reuses every committed chunk and generates only the rest.
export function isTtsNarrationIncomplete(row: { blockOrder: string[] }) {
  return row.blockOrder.length === 0
}

export function buildTtsResumePayload(row: { lang: string; refId: string }) {
  return { force: false, langs: [row.lang], refId: row.refId }
}

export function formatDateString(value?: string) {
  if (!value) return '-'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return value

  return new Intl.DateTimeFormat('zh-CN', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(date)
}
