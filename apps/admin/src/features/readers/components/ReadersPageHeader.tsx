import { Heart, RefreshCw } from 'lucide-react'

import { useI18n } from '~/i18n'
import type { HeaderAction } from '~/ui/layout/page-layout'
import { PageHeader } from '~/ui/layout/page-layout'

import { presentSponsorsImportModal } from './modals/SponsorsImportModal'

export function ReadersPageHeader(props: {
  count?: number
  isFetching: boolean
  onRefresh: () => void
}) {
  const { format, t } = useI18n()
  const actions: HeaderAction[] = [
    {
      icon: Heart,
      iconOnly: true,
      kind: 'button',
      label: t('readers.sponsors.import.button'),
      onClick: () => void presentSponsorsImportModal(),
    },
    {
      disabled: props.isFetching,
      icon: RefreshCw,
      iconOnly: true,
      kind: 'button',
      label: t('readers.refresh'),
      onClick: props.onRefresh,
    },
  ]
  return (
    <PageHeader
      actions={actions}
      count={props.count != null ? format.number(props.count) : undefined}
    />
  )
}
