import { useMemo, useState } from 'react'
import type { TopicModel } from '~/models/topic'

import { useI18n } from '~/i18n'
import { cn } from '~/utils/cn'

import { getInitial } from '../utils/topic-form'

export function TopicAvatar(props: { className?: string; topic: TopicModel }) {
  const { t } = useI18n()
  const label = useMemo(() => getInitial(props.topic.name), [props.topic.name])
  // An icon URL that fails to load falls back to the initial instead of an empty box.
  const [failedIcon, setFailedIcon] = useState<string | null>(null)

  if (props.topic.icon && failedIcon !== props.topic.icon) {
    return (
      <img
        alt={t('topics.detail.iconAlt', { name: props.topic.name })}
        className={cn(
          'size-10 shrink-0 rounded bg-surface-inset object-cover',
          props.className,
        )}
        loading="lazy"
        onError={() => setFailedIcon(props.topic.icon ?? null)}
        src={props.topic.icon}
      />
    )
  }

  return (
    <div
      className={cn(
        'flex size-10 shrink-0 items-center justify-center rounded bg-surface-inset text-sm font-semibold text-fg-muted',
        props.className,
      )}
    >
      {label}
    </div>
  )
}
