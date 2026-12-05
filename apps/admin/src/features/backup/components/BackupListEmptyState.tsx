import { Database, Upload } from 'lucide-react'

import { useI18n } from '~/i18n'
import { EmptyState } from '~/ui/patterns/EmptyState'
import { Button } from '~/ui/primitives/button'

export function BackupListEmptyState(props: { onRestore: () => void }) {
  const { t } = useI18n()
  return (
    <div className="flex h-full items-center justify-center px-6">
      <EmptyState
        action={
          <Button onClick={props.onRestore} type="button" variant="secondary">
            <Upload aria-hidden="true" className="size-4" />
            {t('backup.actions.uploadRestore')}
          </Button>
        }
        icon={Database}
        title={t('backup.listEmpty.sentence')}
      />
    </div>
  )
}
