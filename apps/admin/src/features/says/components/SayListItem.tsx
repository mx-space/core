import { Quote, User } from 'lucide-react'

import type { SayModel } from '~/models/say'
import type { ListAction } from '~/ui/list-actions'
import { buildMenuItemsFromActions, RowActions } from '~/ui/list-actions'
import { ContextMenuTrigger } from '~/ui/overlay/context-menu'

import { formatSayDate } from '../utils/format'

export function SayListItem(props: {
  actions: ReadonlyArray<ListAction<SayModel>>
  say: SayModel
}) {
  return (
    <ContextMenuTrigger
      items={() => buildMenuItemsFromActions(props.actions, props.say)}
    >
      <article className="group border-b border-border px-4 py-4 transition-colors last:border-b-0 hover:bg-surface-inset data-popup-open:bg-surface-inset">
        <div className="flex gap-3">
          <Quote
            aria-hidden="true"
            className="mt-0.5 size-5 shrink-0 text-fg-subtle"
          />
          <div className="min-w-0 flex-1">
            <p className="text-base leading-relaxed text-fg">
              {props.say.text}
            </p>
            <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-fg-muted">
              {props.say.author ? (
                <span className="flex items-center gap-1">
                  <User aria-hidden="true" className="size-3.5" />
                  {props.say.author}
                </span>
              ) : null}
              {props.say.source ? (
                <span className="text-fg-subtle">-- {props.say.source}</span>
              ) : null}
              {props.say.createdAt ? (
                <time className="text-fg-subtle" dateTime={props.say.createdAt}>
                  {formatSayDate(props.say.createdAt)}
                </time>
              ) : null}
            </div>
          </div>
          <RowActions
            actions={props.actions}
            className="self-start"
            target={props.say}
          />
        </div>
      </article>
    </ContextMenuTrigger>
  )
}
