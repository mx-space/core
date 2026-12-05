import { Database } from 'lucide-react'

import { useI18n } from '~/i18n'
import { EmptyState } from '~/ui/patterns/EmptyState'
import { Button } from '~/ui/primitives/button'

export function BackupDetailEmptyState(props: { onBack: () => void }) {
  const { t } = useI18n()
  return (
    <div className="flex h-full min-h-72 items-center justify-center bg-surface-card px-4">
      <EmptyState
        action={
          <Button onClick={props.onBack} type="button" variant="secondary">
            {t('backup.detail.backToList')}
          </Button>
        }
        icon={Database}
        title={t('backup.detail.notFound')}
      />
    </div>
  )
}
