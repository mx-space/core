import { useState } from 'react'

import { useI18n } from '~/i18n'
import { ModalFooter, ModalTitle } from '~/ui/feedback/modal'
import { present, useModal } from '~/ui/feedback/modal-imperative'
import { Button } from '~/ui/primitives/button'
import { Checkbox } from '~/ui/primitives/checkbox'

export interface RollbackChoice {
  backupFirst: boolean
}

function RollbackConfirmDialog(props: { filename: string }) {
  const modal = useModal<RollbackChoice>()
  const { t } = useI18n()
  const [typed, setTyped] = useState('')
  const [backupFirst, setBackupFirst] = useState(true)
  const matches = typed.trim() === props.filename

  return (
    <div className="flex w-full flex-col">
      <div className="px-6 pt-5 pb-2">
        <ModalTitle className="text-lg leading-snug font-semibold text-fg">
          {t('backup.rollback.title')}
        </ModalTitle>
      </div>
      <div className="space-y-4 px-6 pb-4 text-sm text-fg-muted">
        <p>{t('backup.rollback.description')}</p>
        <label className="flex flex-col gap-1.5">
          <span>{t('common.typeToConfirm', { text: props.filename })}</span>
          <input
            autoComplete="off"
            className="h-8 rounded-sm border border-border-strong bg-surface-card px-2.5 font-mono text-sm text-fg outline-hidden focus-visible:border-accent"
            data-confirm-input=""
            onChange={(event) => setTyped(event.target.value)}
            spellCheck={false}
            value={typed}
          />
        </label>
        <Checkbox
          checked={backupFirst}
          label={t('backup.rollback.backupFirst')}
          onCheckedChange={setBackupFirst}
        />
      </div>
      <ModalFooter>
        <Button autoFocus onClick={() => modal.dismiss()} variant="secondary">
          {t('common.cancel')}
        </Button>
        <Button
          className="bg-danger text-surface-card hover:bg-danger/90"
          disabled={!matches}
          onClick={() => modal.close({ backupFirst })}
        >
          {t('backup.rollback.confirm')}
        </Button>
      </ModalFooter>
    </div>
  )
}

export async function presentRollbackConfirm(filename: string) {
  return present<{ filename: string }, RollbackChoice>(
    RollbackConfirmDialog,
    { filename },
    { modalProps: { popupStyle: { width: 'min(92vw, 30rem)' } } },
  )
}
