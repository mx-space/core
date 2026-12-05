import { Inbox } from 'lucide-react'

import { useI18n } from '~/i18n'
import { EmptyState } from '~/ui/patterns/EmptyState'
import { ButtonLink } from '~/ui/primitives/button'

export function DraftListEmpty() {
  const { t } = useI18n()
  return (
    <div className="flex h-full min-h-[24rem] items-center justify-center px-4">
      <EmptyState
        action={
          <ButtonLink to="/posts/edit" variant="secondary">
            {t('drafts.newPost')}
          </ButtonLink>
        }
        icon={Inbox}
        title={t('drafts.empty.description')}
      />
    </div>
  )
}
