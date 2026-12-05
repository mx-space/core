import { Search } from 'lucide-react'

import { useI18n } from '~/i18n'
import { EmptyState } from '~/ui/patterns/EmptyState'
import { Button } from '~/ui/primitives/button'

export function SearchIndexCenteredEmpty(props: {
  actionLabel: string
  onAction: () => void
  title: string
}) {
  return (
    <div className="flex h-full min-h-72 items-center justify-center px-6">
      <EmptyState
        action={
          <Button onClick={props.onAction} type="button" variant="secondary">
            {props.actionLabel}
          </Button>
        }
        icon={Search}
        title={props.title}
      />
    </div>
  )
}

export function SearchIndexNotFound(props: { onBack: () => void }) {
  const { t } = useI18n()
  return (
    <SearchIndexCenteredEmpty
      actionLabel={t('searchIndex.detail.backToList')}
      onAction={props.onBack}
      title={t('searchIndex.detail.notFound')}
    />
  )
}
