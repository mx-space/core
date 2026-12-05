import { Check, Loader2, Save } from 'lucide-react'

import { useI18n } from '~/i18n'
import { Button } from '~/ui/primitives/button'

export interface SaveBarProps {
  count: number
  onDiscard: () => void
  onSave: () => void
  saving: boolean
}

export function SaveBar(props: SaveBarProps) {
  const { t } = useI18n()

  if (props.count === 0)
    return (
      <span
        className="inline-flex items-center gap-1.5 text-xs text-fg-subtle"
        data-save-state="saved"
      >
        <Check aria-hidden="true" className="size-3.5" />
        {t('common.saved')}
      </span>
    )

  return (
    <div className="flex items-center gap-2" data-save-state="dirty">
      <span className="inline-flex items-center gap-2 text-xs tabular-nums text-fg-muted">
        <span aria-hidden="true" className="size-1.5 rounded-full bg-warning" />
        {t('common.unsavedCount', { count: props.count })}
      </span>
      <Button
        className="h-8 px-2"
        disabled={props.saving}
        onClick={props.onDiscard}
        type="button"
        variant="subtle"
      >
        {t('common.discard')}
      </Button>
      <Button
        className="h-8 px-2"
        disabled={props.saving}
        onClick={props.onSave}
        type="button"
      >
        {props.saving ? (
          <Loader2 aria-hidden="true" className="size-4 animate-spin" />
        ) : (
          <Save aria-hidden="true" className="size-4" />
        )}
        {t('common.save')}
      </Button>
    </div>
  )
}
