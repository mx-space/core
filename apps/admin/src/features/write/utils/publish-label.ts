import type { PublishTaskPayload } from '~/api/publish-jobs'
import type { TranslationKey } from '~/i18n/types'

type PublishOperation = PublishTaskPayload['operation']

export type WriteIssueField =
  'category' | 'order' | 'password' | 'pinOrder' | 'slug' | 'text' | 'title'

export interface WriteIssue {
  field: WriteIssueField
  message: string
}

const labelKeys: Record<PublishOperation, TranslationKey> = {
  'first-publish': 'write.header.publish',
  'online-update': 'write.publishProcess.updateOnline',
  republish: 'write.publishProcess.republish',
}

export function getPublishOperation(input: {
  isEditing: boolean
  isPublished: boolean
  publishedRevisionId: string | null | undefined
}): PublishOperation {
  if (!input.isEditing) return 'first-publish'
  if (input.isPublished) return 'online-update'
  return input.publishedRevisionId === null ? 'first-publish' : 'republish'
}

const metaPanelFields = new Set<WriteIssueField>([
  'category',
  'order',
  'password',
  'pinOrder',
  'slug',
])

export function isMetaPanelField(field: WriteIssueField) {
  return metaPanelFields.has(field)
}

export function getPublishButtonState(input: {
  canSubmit: boolean
  conflictResolving: boolean
  loading: boolean
  operation: PublishOperation
  saving: boolean
}): {
  disabled: boolean
  labelKey: TranslationKey
  reasonKey: TranslationKey | null
} {
  const reasonKey: TranslationKey | null = input.saving
    ? 'write.publish.blocked.saving'
    : input.loading
      ? 'write.publish.blocked.loading'
      : input.conflictResolving
        ? 'write.publish.blocked.conflict'
        : !input.canSubmit
          ? 'write.publish.blocked.noChanges'
          : null
  return {
    disabled: reasonKey !== null,
    labelKey: labelKeys[input.operation],
    reasonKey,
  }
}
