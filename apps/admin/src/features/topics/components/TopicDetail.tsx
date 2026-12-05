import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Edit3, Loader2, Trash2 } from 'lucide-react'
import { useEffect, useState } from 'react'
import { toast } from 'sonner'

import { getNotesByTopic, getTopic } from '~/api/topics'
import {
  useCollectionDetailQuery,
  useCollectionListQuery,
  useEntity,
  useEntityList,
} from '~/data/resource/hooks'
import { notes as notesCollection } from '~/data/resources/note'
import { patchNoteFields } from '~/data/resources/note.mutations'
import { topics } from '~/data/resources/topic'
import { useI18n } from '~/i18n'
import type { NoteModel } from '~/models/note'
import type { TopicModel } from '~/models/topic'
import { adminQueryKeys } from '~/query/keys'
import { confirmDialog } from '~/ui/feedback/confirm'
import { DetailHeader } from '~/ui/layout/detail-header'
import { Button } from '~/ui/primitives/button'
import { Scroll } from '~/ui/primitives/scroll'

import { topicNotesPageSize } from '../constants'
import { getErrorMessage } from '../utils/errors'
import { presentAddNotesToTopic } from './AddNotesToTopicModal'
import { DetailError } from './DetailError'
import { TopicDetailSkeleton } from './TopicDetailSkeleton'
import { TopicNotesSection } from './TopicNotesSection'
import { TopicSummary } from './TopicSummary'

export function TopicDetail(props: {
  deleting: boolean
  onBack: () => void
  onDelete: (topic: TopicModel) => void
  onEdit: (topic: TopicModel) => void
  topicId: string
}) {
  const { t } = useI18n()
  const queryClient = useQueryClient()
  const [notesPage, setNotesPage] = useState(1)

  const topic = useEntity(topics, props.topicId)
  const topicQuery = useCollectionDetailQuery(topics, {
    queryFn: () => getTopic(props.topicId),
    queryKey: adminQueryKeys.topics.detail(props.topicId),
  })
  const topicNotesKey = adminQueryKeys.topics.notes({
    page: notesPage,
    size: topicNotesPageSize,
    topicId: props.topicId,
  })
  const notesQuery = useCollectionListQuery(notesCollection, {
    queryFn: () =>
      getNotesByTopic(props.topicId, {
        page: notesPage,
        size: topicNotesPageSize,
      }),
    queryKey: topicNotesKey,
    toPage: (result) => ({
      items: result.data as NoteModel[],
      pagination: result.pagination,
    }),
  })
  const notesList = useEntityList(notesCollection, topicNotesKey, {
    keepPrevious: true,
  })

  useEffect(() => {
    setNotesPage(1)
  }, [props.topicId])

  const notes = notesList.items
  const notesPagination = notesList.pagination

  const removeNoteMutation = useMutation({
    mutationFn: (noteId: string) => patchNoteFields(noteId, { topicId: null }),
    onError: (error: unknown) =>
      toast.error(getErrorMessage(error, t('topics.detail.removeRefFailed'))),
    onSuccess: async () => {
      toast.success(t('topics.detail.removeRefSuccess'))
      await queryClient.invalidateQueries({
        queryKey: adminQueryKeys.topics.notesRoot(props.topicId),
      })
      await queryClient.invalidateQueries({
        queryKey: adminQueryKeys.notes.root,
      })
    },
  })

  const openAddNotes = async () => {
    const ok = await presentAddNotesToTopic(props.topicId)
    if (ok) {
      setNotesPage(1)
      await queryClient.invalidateQueries({
        queryKey: adminQueryKeys.topics.notesRoot(props.topicId),
      })
      await queryClient.invalidateQueries({
        queryKey: adminQueryKeys.notes.root,
      })
    }
  }

  return (
    <div className="flex h-full min-h-0 flex-col">
      <DetailHeader
        actions={
          topic ? (
            <>
              <Button
                onClick={() => props.onEdit(topic)}
                type="button"
                variant="secondary"
              >
                <Edit3 aria-hidden="true" className="size-4" />
                {t('common.edit')}
              </Button>
              <Button
                className="text-danger hover:text-danger"
                disabled={props.deleting}
                onClick={() => props.onDelete(topic)}
                type="button"
                variant="ghost"
              >
                {props.deleting ? (
                  <Loader2 aria-hidden="true" className="size-4 animate-spin" />
                ) : (
                  <Trash2 aria-hidden="true" className="size-4" />
                )}
                {t('common.delete')}
              </Button>
            </>
          ) : null
        }
        onBack={props.onBack}
        title={t('topics.detail.title')}
      />

      <Scroll className="flex-1" innerClassName="p-5">
        {topicQuery.isLoading ? (
          <TopicDetailSkeleton />
        ) : topicQuery.isError || !topic ? (
          <DetailError onRetry={() => void topicQuery.refetch()} />
        ) : (
          <>
            <TopicSummary topic={topic} />
            <TopicNotesSection
              loading={notesQuery.isLoading && notes.length === 0}
              notes={notes}
              onAdd={() => void openAddNotes()}
              onRemove={async (note) => {
                const ok = await confirmDialog({
                  destructive: true,
                  title: t('topics.notes.confirmRemove', {
                    title: note.title ?? '',
                  }),
                })
                if (ok) removeNoteMutation.mutate(note.id!)
              }}
              pagination={notesPagination}
              page={notesPage}
              setPage={setNotesPage}
            />
          </>
        )}
      </Scroll>
    </div>
  )
}
