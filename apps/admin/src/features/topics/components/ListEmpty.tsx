import { Hash } from 'lucide-react'

import { useI18n } from '~/i18n'
import { EmptyState } from '~/ui/patterns/EmptyState'
import { Button } from '~/ui/primitives/button'

export function ListEmpty(props: { onCreate: () => void }) {
  const { t } = useI18n()
  return (
    <div className="flex h-full items-center justify-center px-4">
      <EmptyState
        action={
          <Button onClick={props.onCreate} type="button" variant="secondary">
            {t('topics.empty.create')}
          </Button>
        }
        icon={Hash}
        title={t('topics.empty.title')}
      />
    </div>
  )
}
