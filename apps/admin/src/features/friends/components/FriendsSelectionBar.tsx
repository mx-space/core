import { ArrowRightLeft, BellOff, Check, Trash2, X } from 'lucide-react'

import { ContentListBulkButton } from '~/features/_shared/components/content-list-toolbar'
import { useI18n } from '~/i18n'

export function FriendsSelectionBar(props: {
  count: number
  disabled: boolean
  onApprove: () => void
  onChangeState: () => void
  onClear: () => void
  onReject: () => void
  onRejectSilently: () => void
  onRemove: () => void
  pendingTab: boolean
}) {
  const { t } = useI18n()
  const icon = 'size-3.5'
  return (
    <>
      <span className="whitespace-nowrap text-xs tabular-nums text-fg-muted">
        {t('common.selection.selectedCount', { count: props.count })}
      </span>
      {props.pendingTab ? (
        <>
          <ContentListBulkButton
            disabled={props.disabled}
            icon={<Check aria-hidden="true" className={icon} />}
            onClick={props.onApprove}
          >
            {t('friends.row.pass')}
          </ContentListBulkButton>
          <ContentListBulkButton
            disabled={props.disabled}
            icon={<X aria-hidden="true" className={icon} />}
            onClick={props.onReject}
          >
            {t('friends.row.reject')}
          </ContentListBulkButton>
          <ContentListBulkButton
            disabled={props.disabled}
            icon={<BellOff aria-hidden="true" className={icon} />}
            onClick={props.onRejectSilently}
          >
            {t('friends.row.rejectSilently')}
          </ContentListBulkButton>
        </>
      ) : (
        <ContentListBulkButton
          disabled={props.disabled}
          icon={<ArrowRightLeft aria-hidden="true" className={icon} />}
          onClick={props.onChangeState}
        >
          {t('friends.row.changeState')}
        </ContentListBulkButton>
      )}
      <ContentListBulkButton
        danger
        disabled={props.disabled}
        icon={<Trash2 aria-hidden="true" className={icon} />}
        onClick={props.onRemove}
      >
        {t('friends.row.remove')}
      </ContentListBulkButton>
      <button
        aria-label={t('common.cancel')}
        className="outline-hidden inline-flex size-7 shrink-0 items-center justify-center rounded-sm text-fg-subtle transition-colors hover:bg-surface-inset hover:text-fg focus-visible:ring-[3px] focus-visible:ring-accent/15"
        onClick={props.onClear}
        type="button"
      >
        <X aria-hidden="true" className={icon} />
      </button>
    </>
  )
}
