import { ExternalLink, Loader2 } from 'lucide-react'
import { useState } from 'react'
import { useNavigate } from 'react-router'
import { toast } from 'sonner'

import { getEnrichmentIdByKey } from '~/api/enrichment'
import type { AITask } from '~/api/tasks'
import { useI18n } from '~/i18n'
import { Button, ButtonLink } from '~/ui/primitives/button'

import { getTaskTarget } from '../utils/task-timeline'

export function TaskTargetLink(props: { task: AITask }) {
  const { t } = useI18n()
  const navigate = useNavigate()
  const [resolving, setResolving] = useState(false)
  const target = getTaskTarget(props.task)
  if (!target) return null

  if (target.kind === 'article')
    return (
      <ButtonLink className="mb-5" to={target.to} variant="subtle">
        <ExternalLink aria-hidden="true" className="size-4" />
        {t('tasks.target.openArticle')}
      </ButtonLink>
    )

  const openEnrichment = async () => {
    setResolving(true)
    try {
      const { id } = await getEnrichmentIdByKey({
        externalId: target.externalId,
        locale: target.locale,
        provider: target.provider,
      })
      navigate(`/enrichment/${encodeURIComponent(id)}`)
    } catch {
      toast.error(t('tasks.target.enrichmentMissing'))
    } finally {
      setResolving(false)
    }
  }

  return (
    <Button
      className="mb-5"
      disabled={resolving}
      onClick={() => void openEnrichment()}
      type="button"
      variant="subtle"
    >
      {resolving ? (
        <Loader2 aria-hidden="true" className="size-4 animate-spin" />
      ) : (
        <ExternalLink aria-hidden="true" className="size-4" />
      )}
      {t('tasks.target.openEnrichment')}
    </Button>
  )
}
