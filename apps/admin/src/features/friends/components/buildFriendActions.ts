import { ArrowRightLeft, BellOff, Pencil, Trash2 } from 'lucide-react'

import type { TranslationKey } from '~/i18n/types'
import type { LinkModel } from '~/models/link'
import { LinkState } from '~/models/link'
import type { ListAction } from '~/ui/list-actions'

export interface FriendActionHandlers {
  approve: (link: LinkModel) => void
  changeState: (link: LinkModel) => void
  edit: (link: LinkModel) => void
  reject: (link: LinkModel) => void
  rejectSilently: (link: LinkModel) => void
  remove: (link: LinkModel) => Promise<void> | void
}

const isPending = (link: LinkModel | undefined) =>
  link?.state === LinkState.Audit

export function buildFriendActions(
  deps: FriendActionHandlers,
  t: (key: TranslationKey) => string,
): ReadonlyArray<ListAction<LinkModel>> {
  return [
    {
      icon: Pencil,
      key: 'edit',
      label: t('friends.row.edit'),
      run: ([target]) => {
        if (target) deps.edit(target)
      },
    },
    {
      available: ([target]) => isPending(target),
      key: 'approve',
      label: t('friends.row.pass'),
      run: ([target]) => {
        if (target) deps.approve(target)
      },
    },
    {
      available: ([target]) => isPending(target),
      key: 'reject',
      label: t('friends.row.reject'),
      run: ([target]) => {
        if (target) deps.reject(target)
      },
    },
    {
      available: ([target]) => isPending(target),
      icon: BellOff,
      key: 'rejectSilently',
      label: t('friends.row.rejectSilently'),
      run: ([target]) => {
        if (target) deps.rejectSilently(target)
      },
    },
    {
      icon: ArrowRightLeft,
      key: 'changeState',
      label: t('friends.row.changeState'),
      run: ([target]) => {
        if (target) deps.changeState(target)
      },
    },
    {
      danger: true,
      icon: Trash2,
      key: 'delete',
      label: t('friends.row.remove'),
      run: ([target]) => (target ? deps.remove(target) : undefined),
    },
  ]
}
