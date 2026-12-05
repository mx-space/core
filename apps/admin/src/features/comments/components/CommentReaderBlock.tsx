import { useQuery } from '@tanstack/react-query'
import { ArrowUpRight, Ban } from 'lucide-react'
import { Link } from 'react-router'

import { getReader } from '~/api/readers'
import { presentBanReaderModal } from '~/features/readers/components/modals/BanReaderModal'
import { useReaderMutations } from '~/features/readers/hooks/useReaderMutations'
import { useI18n } from '~/i18n'
import { adminQueryKeys } from '~/query/keys'
import { Button } from '~/ui/primitives/button'

export function CommentReaderBlock(props: { readerId: string }) {
  const { t } = useI18n()
  const mutations = useReaderMutations()
  const readerQuery = useQuery({
    queryFn: () => getReader(props.readerId),
    queryKey: adminQueryKeys.readers.detail(props.readerId),
  })
  const reader = readerQuery.data

  const handleBan = async () => {
    if (!reader) return
    const reason = await presentBanReaderModal(reader)
    if (reason === undefined) return
    mutations.banReader.mutate({ id: reader.id, reason: reason || undefined })
  }

  return (
    <div
      className="flex flex-wrap items-center gap-2 pt-1"
      data-testid="comments-reader-block"
    >
      <Link
        className="inline-flex items-center gap-1 text-xs text-accent hover:underline"
        to={`/readers/${props.readerId}`}
      >
        {t('comments.sidebar.viewReader')}
        <ArrowUpRight aria-hidden="true" className="size-3" />
      </Link>
      {reader && reader.role !== 'owner' ? (
        reader.bannedAt ? (
          <span className="text-xs text-danger">{t('readers.row.banned')}</span>
        ) : (
          <Button
            className="h-7 gap-1 px-2 text-xs text-danger"
            disabled={mutations.banReader.isPending}
            onClick={() => void handleBan()}
            type="button"
            variant="subtle"
          >
            <Ban aria-hidden="true" className="size-3" />
            {t('comments.sidebar.banReader')}
          </Button>
        )
      ) : null}
    </div>
  )
}
