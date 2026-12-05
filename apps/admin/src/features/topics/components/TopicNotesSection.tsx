import { ExternalLink, Plus, Search, X } from 'lucide-react'
import { useMemo } from 'react'
import { useNavigate } from 'react-router'
import type { Pager } from '~/models/base'
import type { NoteModel } from '~/models/note'

import { useI18n } from '~/i18n'
import { CompactPagination } from '~/ui/data/compact-pagination'
import type { ListAction } from '~/ui/list-actions'
import { Button } from '~/ui/primitives/button'

import { topicNotesPageSize } from '../constants'
import { NoteListSkeleton } from './NoteListSkeleton'
import { TopicNoteRow, topicNoteExternalHref } from './TopicNoteRow'

export function TopicNotesSection(props: {
  loading: boolean
  notes: Partial<NoteModel>[]
  onAdd: () => void
  onRemove: (note: Partial<NoteModel>) => void
  page: number
  pagination?: Pager
  setPage: (page: number) => void
}) {
  const { t } = useI18n()
  const navigate = useNavigate()
  const { onRemove } = props
  const actions = useMemo<ListAction<Partial<NoteModel>>[]>(
    () => [
      {
        available: ([note]) => Boolean(note && topicNoteExternalHref(note)),
        icon: ExternalLink,
        key: 'open-external',
        label: t('topics.notes.openExternal'),
        run: ([note]) => {
          const href = topicNoteExternalHref(note)
          if (href) window.open(href, '_blank', 'noopener,noreferrer')
        },
      },
      {
        available: ([note]) => Boolean(note?.id),
        icon: Search,
        key: 'find-in-list',
        label: t('topics.notes.findInList'),
        run: ([note]) =>
          navigate(
            `/notes?keyword=${encodeURIComponent(note.title || t('topics.notes.unnamed'))}`,
          ),
      },
      {
        available: ([note]) => Boolean(note?.id),
        danger: true,
        icon: X,
        key: 'remove',
        label: t('topics.notes.removeFromTopic'),
        run: ([note]) => onRemove(note),
      },
    ],
    [navigate, onRemove, t],
  )

  return (
    <section>
      <div className="mb-3 flex items-center justify-between">
        <h3 className="text-sm font-medium text-fg-muted">
          {t('topics.notes.title')}
          {props.pagination ? (
            <span className="ml-1 text-xs text-fg-subtle">
              ({props.pagination.total})
            </span>
          ) : null}
        </h3>
        <Button onClick={props.onAdd} type="button" variant="secondary">
          <Plus aria-hidden="true" className="size-4" />
          {t('topics.notes.add')}
        </Button>
      </div>

      {props.loading ? (
        <NoteListSkeleton />
      ) : props.notes.length === 0 ? (
        <p className="rounded border border-dashed border-border bg-surface-inset px-4 py-6 text-center text-sm text-fg-subtle">
          {t('topics.notes.empty')}
        </p>
      ) : (
        <div className="overflow-hidden rounded border border-border">
          {props.notes.map((note) => (
            <TopicNoteRow actions={actions} key={note.id} note={note} />
          ))}
        </div>
      )}

      {props.pagination && props.pagination.totalPages > 1 ? (
        <div className="mt-4 flex items-center justify-between gap-3">
          <span className="text-xs tabular-nums text-fg-subtle">
            {t('topics.notes.pageIndicator', { page: props.page })}
          </span>
          <CompactPagination
            onPageChange={props.setPage}
            onPageSizeChange={() => undefined}
            page={props.page}
            pageCount={props.pagination.totalPages}
            pageSize={topicNotesPageSize}
            pageSizes={[topicNotesPageSize]}
          />
        </div>
      ) : null}
    </section>
  )
}
