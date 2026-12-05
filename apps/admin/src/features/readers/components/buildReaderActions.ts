import { Ban, MessageSquare, ShieldCheck } from 'lucide-react'

import type { ReaderModel } from '~/api/readers'
import type { TranslationKey } from '~/i18n/types'
import type { ListAction } from '~/ui/list-actions'

export interface ReaderActionHandlers {
  ban: (reader: ReaderModel) => Promise<void> | void
  currentUserId: string | null
  openComments: (reader: ReaderModel) => void
  unban: (reader: ReaderModel) => void
}

export function buildReaderActions(
  deps: ReaderActionHandlers,
  t: (key: TranslationKey) => string,
): ReadonlyArray<ListAction<ReaderModel>> {
  return [
    {
      available: ([target]) => Boolean(target?.email),
      icon: MessageSquare,
      key: 'comments',
      label: t('readers.action.viewComments'),
      run: ([target]) => {
        if (target) deps.openComments(target)
      },
    },
    {
      available: ([target]) => Boolean(target?.bannedAt),
      icon: ShieldCheck,
      key: 'unban',
      label: t('readers.action.unban'),
      run: ([target]) => {
        if (target) deps.unban(target)
      },
    },
    {
      available: ([target]) =>
        Boolean(target) &&
        !target.bannedAt &&
        target.role !== 'owner' &&
        target.id !== deps.currentUserId,
      danger: true,
      icon: Ban,
      key: 'ban',
      label: t('readers.action.ban'),
      run: ([target]) => (target ? deps.ban(target) : undefined),
    },
  ]
}

export function readerCommentsPath(email: string) {
  return `/comments?tab=all&author=${encodeURIComponent(email)}`
}
