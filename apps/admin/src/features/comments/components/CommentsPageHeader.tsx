import { CheckCheck, RefreshCw } from 'lucide-react'

import { useI18n } from '~/i18n'
import type { HeaderAction } from '~/ui/layout/page-layout'
import { PageHeader } from '~/ui/layout/page-layout'

export function CommentsPageHeader(props: {
  count?: number
  isRefreshing: boolean
  markAllReadPending: boolean
  onMarkAllRead?: () => void
  onRefresh: () => void
  unreadCount: number
}) {
  const { format, t } = useI18n()
  const actions: HeaderAction[] = [
    {
      disabled: props.isRefreshing,
      icon: RefreshCw,
      iconOnly: true,
      kind: 'button',
      label: t('common.refresh'),
      onClick: props.onRefresh,
    },
  ]
  if (props.onMarkAllRead) {
    actions.push({
      disabled: props.unreadCount === 0 || props.markAllReadPending,
      icon: CheckCheck,
      kind: 'button',
      label: t('comments.markAllRead.action'),
      onClick: props.onMarkAllRead,
      primary: true,
    })
  }
  return (
    <PageHeader
      actions={actions}
      count={props.count != null ? format.number(props.count) : undefined}
    />
  )
}
