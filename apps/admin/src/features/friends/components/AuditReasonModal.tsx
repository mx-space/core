import { useMutation } from '@tanstack/react-query'
import { useState } from 'react'
import { toast } from 'sonner'

import {
  auditLinksWithReason,
  setLinksState,
} from '~/data/resources/link.mutations'
import { useI18n } from '~/i18n'
import type { LinkModel } from '~/models/link'
import { LinkState, LinkStateNameKeys } from '~/models/link'
import { ModalFooter, ModalHeader } from '~/ui/feedback/modal'
import { present, useModal } from '~/ui/feedback/modal-imperative'
import { Button } from '~/ui/primitives/button'
import { Checkbox } from '~/ui/primitives/checkbox'
import { SelectField } from '~/ui/primitives/select'
import { TextArea } from '~/ui/primitives/text-field'

interface AuditReasonModalProps {
  initialState?: LinkState
  links: LinkModel[]
}

function AuditReasonModal(props: AuditReasonModalProps) {
  const { t } = useI18n()
  const modal = useModal<boolean>()
  const [state, setState] = useState(props.initialState ?? LinkState.Pass)
  const [reason, setReason] = useState('')
  const [notify, setNotify] = useState(true)
  const ids = props.links.map((link) => link.id)

  const mutation = useMutation({
    mutationFn: () =>
      notify
        ? auditLinksWithReason(ids, reason, state)
        : setLinksState(ids, state),
    onSuccess: ({ failedCount, successCount }) => {
      if (failedCount > 0) {
        toast.warning(
          t('common.batch.partial', {
            failed: failedCount,
            success: successCount,
          }),
        )
      } else {
        toast.success(
          notify
            ? t('friends.toast.auditSent')
            : t('friends.toast.stateUpdated'),
        )
      }
      if (successCount > 0) modal.close(true)
    },
  })

  const title =
    props.links.length === 1
      ? t('friends.audit.dialogTitle')
      : t('friends.audit.batchTitle', { count: props.links.length })

  return (
    <div className="flex w-full flex-col">
      <ModalHeader title={title} />
      <div className="grid gap-4 px-5 py-4">
        <label className="grid gap-1.5 text-sm">
          <span className="font-medium text-fg-muted">
            {t('friends.audit.state')}
          </span>
          <SelectField
            onValueChange={setState}
            options={Object.entries(LinkStateNameKeys)
              .filter(([key]) => key !== 'Audit')
              .map(([key, labelKey]) => ({
                label: t(labelKey),
                value: LinkState[key as keyof typeof LinkState],
              }))}
            triggerClassName="h-10"
            value={state}
          />
        </label>
        <Checkbox
          aria-label={t('friends.audit.notify')}
          checked={notify}
          label={t('friends.audit.notify')}
          onCheckedChange={setNotify}
        />
        {notify ? (
          <TextArea
            controlClassName="min-h-24"
            label={t('friends.audit.reason')}
            maxLength={200}
            onChange={setReason}
            onKeyDown={(event) => {
              if (
                event.key === 'Enter' &&
                (event.metaKey || event.ctrlKey) &&
                !mutation.isPending
              ) {
                mutation.mutate()
              }
            }}
            placeholder={t('friends.audit.reasonPlaceholder')}
            value={reason}
          />
        ) : null}
      </div>
      <ModalFooter>
        <Button onClick={() => modal.dismiss()} type="button" variant="subtle">
          {t('common.cancel')}
        </Button>
        <Button
          disabled={mutation.isPending}
          onClick={() => mutation.mutate()}
          type="button"
        >
          {notify ? t('friends.audit.send') : t('common.confirm')}
        </Button>
      </ModalFooter>
    </div>
  )
}

export async function presentAuditReason(
  links: LinkModel[],
  initialState?: LinkState,
): Promise<boolean | undefined> {
  const handle = present<AuditReasonModalProps, boolean>(
    AuditReasonModal,
    { initialState, links },
    {
      modalProps: { popupStyle: { width: 'min(92vw, 30rem)' } },
    },
  )
  return await handle
}
