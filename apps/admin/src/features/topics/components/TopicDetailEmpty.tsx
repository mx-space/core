import { Hash } from 'lucide-react'

import { useI18n } from '~/i18n'
import { EmptyState } from '~/ui/patterns/EmptyState'
import { Button } from '~/ui/primitives/button'

export function TopicDetailEmpty(props: { onCreate?: () => void }) {
  const { t } = useI18n()
  return (
    <div className="flex h-full min-h-[28rem] items-center justify-center px-4">
      <EmptyState
        action={
          props.onCreate ? (
            <Button onClick={props.onCreate} type="button" variant="secondary">
              {t('topics.empty.create')}
            </Button>
          ) : null
        }
        icon={Hash}
        title={t('topics.detail.empty.hint')}
      />
    </div>
  )
}
