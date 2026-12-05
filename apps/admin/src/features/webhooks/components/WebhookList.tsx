import type { WebhookModel } from '~/api/webhooks'
import { useI18n } from '~/i18n'
import type { ListAction } from '~/ui/list-actions'
import {
  buildMenuItemsFromActions,
  ListRow,
  RowActions,
} from '~/ui/list-actions'
import { Badge } from '~/ui/primitives/badge'
import { cn } from '~/utils/cn'

import { getScopeText } from '../utils/webhooks'
import { StatusDot } from './WebhookPrimitives'

export function WebhookList(props: {
  actions: ListAction<WebhookModel>[]
  onSelect: (webhook: WebhookModel) => void
  selectedId: string | null
  webhooks: WebhookModel[]
}) {
  const { t } = useI18n()
  return (
    <div role="list">
      {props.webhooks.map((webhook) => {
        const current = props.selectedId === webhook.id
        return (
          <ListRow
            ariaCurrent={current}
            as="div"
            className={cn(
              'group flex w-full cursor-default items-center gap-3 border-b border-border px-4 py-3 text-left transition-colors last:border-b-0',
              current
                ? 'bg-surface-inset shadow-[inset_2px_0_0_var(--color-accent)]'
                : 'hover:bg-surface-inset data-popup-open:bg-surface-inset',
            )}
            dataId={webhook.id}
            key={webhook.id}
            menuItems={() => buildMenuItemsFromActions(props.actions, webhook)}
            onSelect={() => props.onSelect(webhook)}
            role="listitem"
          >
            <StatusDot enabled={webhook.enabled} />
            <div className="min-w-0 flex-1">
              <div className="truncate text-sm font-medium text-fg">
                {webhook.payloadUrl || webhook.url}
              </div>
              <div className="mt-0.5 flex items-center gap-2 text-xs text-fg-subtle">
                <span>
                  {t('webhooks.list.eventsSuffix', {
                    count: webhook.events.length,
                  })}
                </span>
                <span>·</span>
                <span>{getScopeText(webhook.scope, t)}</span>
              </div>
            </div>
            <Badge
              pill
              size="sm"
              tone={webhook.enabled ? 'success' : 'neutral'}
              variant="soft"
            >
              {webhook.enabled
                ? t('webhooks.list.enabled')
                : t('webhooks.list.disabled')}
            </Badge>
            <RowActions actions={props.actions} target={webhook} />
          </ListRow>
        )
      })}
    </div>
  )
}
