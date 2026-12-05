import { WEB_URL } from '~/constants/env'
import { useI18n } from '~/i18n'
import type { NoteModel } from '~/models/note'
import type { ListAction } from '~/ui/list-actions'
import { buildMenuItemsFromActions, RowActions } from '~/ui/list-actions'
import { ContextMenuTrigger } from '~/ui/overlay/context-menu'
import { relativeTimeFromNow } from '~/utils/time'

export function topicNoteExternalHref(note: Partial<NoteModel>) {
  return typeof note.nid === 'number' ? `${WEB_URL}/notes/${note.nid}` : null
}

export function TopicNoteRow(props: {
  actions: ReadonlyArray<ListAction<Partial<NoteModel>>>
  note: Partial<NoteModel>
}) {
  const { t } = useI18n()
  const title = props.note.title || t('topics.notes.unnamed')

  return (
    <ContextMenuTrigger
      items={() => buildMenuItemsFromActions(props.actions, props.note)}
    >
      <div className="group flex items-center justify-between gap-4 border-b border-border px-4 py-2.5 last:border-b-0 hover:bg-surface-inset data-popup-open:bg-surface-inset">
        <div className="flex min-w-0 flex-1 items-center gap-2">
          {typeof props.note.nid === 'number' ? (
            <span className="shrink-0 font-mono text-xs text-fg-subtle">
              #{props.note.nid}
            </span>
          ) : null}
          <p className="truncate text-sm font-medium text-fg">{title}</p>
          {props.note.createdAt ? (
            <time
              className="shrink-0 text-xs text-fg-subtle"
              dateTime={props.note.createdAt}
            >
              {relativeTimeFromNow(props.note.createdAt)}
            </time>
          ) : null}
        </div>
        <RowActions actions={props.actions} target={props.note} />
      </div>
    </ContextMenuTrigger>
  )
}
