import { Plus, Webhook } from 'lucide-react'

import { useI18n } from '~/i18n'
import { EmptyState } from '~/ui/patterns/EmptyState'
import { Button } from '~/ui/primitives/button'

export function WebhookListSkeleton() {
  return (
    <div className="animate-pulse">
      {[1, 2, 3, 4].map((index) => (
        <div
          className="flex items-center gap-3 border-b border-border px-4 py-3"
          key={index}
        >
          <div className="size-2 rounded-full bg-border-strong" />
          <div className="min-w-0 flex-1">
            <div className="h-4 w-48 rounded bg-surface-inset" />
            <div className="mt-2 h-3 w-28 rounded bg-surface-inset" />
          </div>
        </div>
      ))}
    </div>
  )
}

export function WebhookPageEmptyState(props: { onCreate: () => void }) {
  const { t } = useI18n()
  return (
    <div className="flex h-full items-center justify-center px-4">
      <EmptyState
        action={
          <Button onClick={props.onCreate} type="button" variant="secondary">
            <Plus aria-hidden="true" className="size-4" />
            {t('webhooks.create')}
          </Button>
        }
        icon={Webhook}
        title={t('webhooks.empty.title')}
      />
    </div>
  )
}

export function WebhookNotFoundState() {
  const { t } = useI18n()
  return (
    <div className="flex h-full items-center justify-center bg-surface-card px-4">
      <EmptyState icon={Webhook} title={t('webhooks.detail.notFound')} />
    </div>
  )
}
