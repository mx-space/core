import { matchLanguage } from '@mx-space/ai'

import type { TranslationKey, TranslationValues } from '~/i18n/types'
import { confirmDialog } from '~/ui/feedback/confirm'

type Translate = (key: TranslationKey, values?: TranslationValues) => string

export function confirmOverwrite(
  t: Translate,
  target: { confirmText: string; kind: string; lang: string },
): Promise<boolean> {
  return confirmDialog({
    confirmText: target.confirmText,
    description: t('ai.overwriteConfirm.description'),
    destructive: true,
    title: t('ai.overwriteConfirm.title', {
      kind: target.kind,
      lang: target.lang,
    }),
  })
}

export async function confirmItemAction(
  t: Translate,
  action: { labelKey: TranslationKey; overwrites?: boolean },
  target: { kind: string; lang: string },
): Promise<boolean> {
  if (!action.overwrites) return true
  return confirmOverwrite(t, { ...target, confirmText: t(action.labelKey) })
}

export function existingLangsOverwritten(input: {
  existingLangs: string[]
  force: boolean
  requestedLangs: string[]
}): string[] {
  if (!input.force) return []
  if (input.requestedLangs.length === 0) return input.existingLangs
  return input.existingLangs.filter(
    (lang) => matchLanguage(lang, input.requestedLangs) !== undefined,
  )
}
