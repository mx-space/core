import { Calendar, HardDrive, Lock, MoreHorizontal } from 'lucide-react'
import { Fragment } from 'react'

import type { BackupFile } from '~/api/backups'
import { useI18n } from '~/i18n'
import { DetailHeader } from '~/ui/layout/detail-header'
import type { ListAction } from '~/ui/list-actions'
import { splitRowActions } from '~/ui/list-actions'
import { DropdownMenu } from '~/ui/overlay/dropdown-menu'
import { Button } from '~/ui/primitives/button'
import { Scroll } from '~/ui/primitives/scroll'

import { formatBackupDate } from '../utils/backup-file'
import { InfoCard } from './InfoCard'

export function BackupDetail(props: {
  actions: ListAction<BackupFile>[]
  item: BackupFile
  onBack: () => void
}) {
  const { t } = useI18n()
  const { inline, menu } = splitRowActions(props.actions, props.item)

  return (
    <div className="flex h-full min-h-0 flex-col">
      <DetailHeader
        actions={
          <>
            {inline.map((action) => {
              const Icon = action.icon!
              return (
                <Button
                  aria-label={String(action.label)}
                  iconOnly
                  key={action.key}
                  onClick={() => void action.run([props.item])}
                  title={String(action.label)}
                  type="button"
                  variant="secondary"
                >
                  <Icon aria-hidden="true" className="size-4" />
                </Button>
              )
            })}
            <DropdownMenu>
              <DropdownMenu.Trigger
                render={
                  <Button
                    aria-label={t('common.moreActions')}
                    iconOnly
                    type="button"
                    variant="ghost"
                  />
                }
              >
                <MoreHorizontal aria-hidden="true" className="size-4" />
              </DropdownMenu.Trigger>
              <DropdownMenu.Content align="end">
                {menu.map((action, index) => {
                  const Icon = action.icon
                  const firstDanger =
                    action.danger && index > 0 && !menu[index - 1].danger
                  return (
                    <Fragment key={action.key}>
                      {firstDanger ? <DropdownMenu.Separator /> : null}
                      <DropdownMenu.Item
                        danger={action.danger}
                        onClick={() => void action.run([props.item])}
                      >
                        {Icon ? (
                          <Icon aria-hidden="true" className="size-4" />
                        ) : null}
                        {action.label}
                      </DropdownMenu.Item>
                    </Fragment>
                  )
                })}
              </DropdownMenu.Content>
            </DropdownMenu>
          </>
        }
        icon={HardDrive}
        onBack={props.onBack}
        subtitle={props.item.filename}
        title={formatBackupDate(props.item.filename)}
      />

      <Scroll className="flex-1" innerClassName="p-6">
        <div className="mx-auto grid max-w-3xl grid-cols-1 gap-4 sm:grid-cols-2">
          <InfoCard
            icon={HardDrive}
            label={t('backup.detail.size')}
            value={props.item.size}
          />
          <InfoCard
            icon={Calendar}
            label={t('backup.detail.createdAt')}
            value={formatBackupDate(props.item.filename)}
          />
          <InfoCard
            icon={Lock}
            label={t('backup.detail.encryption')}
            value={t(
              props.item.encrypted
                ? 'backup.detail.encryptionOn'
                : 'backup.detail.encryptionOff',
            )}
          />
        </div>
      </Scroll>
    </div>
  )
}
