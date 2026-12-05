import { ArrowLeft } from 'lucide-react'
import { useState } from 'react'
import { useParams } from 'react-router'

import { APP_SHELL_HEADER_HEIGHT_CLASS } from '~/constants/layout'
import { useDocumentTitle } from '~/hooks/use-document-title'
import { useI18n } from '~/i18n'
import { MobileHeaderAffordance } from '~/ui/layout/mobile-header-affordance'
import { SaveBar } from '~/ui/layout/save-bar'
import { Button } from '~/ui/primitives/button'
import { Scroll } from '~/ui/primitives/scroll'
import { cn } from '~/utils/cn'

import { AccountSettings } from './account/AccountSettings'
import { MaintenanceSettings } from './maintenance/MaintenanceSettings'
import { MetaPresetSettings } from './meta/MetaPresetSettings'
import { OwnerSettings } from './OwnerSettings'
import { useSettingsRouteContext } from './settings-route-context'
import type { SettingsDirtyAction } from './SettingsActionBar'
import { SettingsActionBarContext } from './SettingsActionBar'
import { SettingsDetailEmpty } from './SettingsDetailEmpty'
import { SystemSettings } from './SystemSettings'

export function SettingsDetailRoute() {
  const { t } = useI18n()
  const { section } = useParams<{ section?: string }>()
  const ctx = useSettingsRouteContext()
  const [dirtyAction, setDirtyAction] = useState<SettingsDirtyAction | null>(
    null,
  )

  const activeGroup = ctx.groups.find((group) => group.key === section)
  const activeTitle = activeGroup
    ? activeGroup.titleKey
      ? t(activeGroup.titleKey)
      : (activeGroup.title ?? '')
    : null
  const activeDescription = activeGroup
    ? activeGroup.descriptionKey
      ? t(activeGroup.descriptionKey)
      : (activeGroup.description ?? '')
    : null

  useDocumentTitle(activeTitle)

  if (!activeGroup) return <SettingsDetailEmpty />

  const hasSaveModel =
    activeGroup.type === 'user' || activeGroup.type === 'system'

  return (
    <SettingsActionBarContext.Provider value={setDirtyAction}>
      <main className="flex h-full min-h-0 min-w-0 flex-col">
        <div
          className={cn(
            'flex shrink-0 items-center justify-between gap-3 border-b border-neutral-200 px-5 dark:border-neutral-800',
            APP_SHELL_HEADER_HEIGHT_CLASS,
          )}
        >
          <div className="flex min-w-0 items-center gap-2">
            <MobileHeaderAffordance />
            <Button
              aria-label={t('settings.owner.mobileBackAria')}
              className="h-8 px-2 lg:hidden"
              onClick={ctx.onBack}
              type="button"
              variant="subtle"
            >
              <ArrowLeft aria-hidden="true" className="size-4" />
            </Button>
            <div className="min-w-0">
              <h1 className="truncate text-sm font-medium text-neutral-950 dark:text-neutral-50">
                {activeTitle}
              </h1>
              <p className="mt-0.5 truncate text-xs text-neutral-500 dark:text-neutral-400">
                {activeDescription}
              </p>
            </div>
          </div>
          {hasSaveModel ? (
            <SaveBar
              count={dirtyAction?.count ?? 0}
              onDiscard={() => dirtyAction?.onDiscard()}
              onSave={() => dirtyAction?.onSaveAll()}
              saving={dirtyAction?.saving ?? false}
            />
          ) : null}
        </div>

        <Scroll className="flex-1" innerClassName="max-w-160 px-5 py-4">
          {activeGroup.type === 'user' ? (
            <OwnerSettings
              onSaved={async () => {
                await ctx.onOwnerSaved()
              }}
            />
          ) : null}
          {activeGroup.type === 'account' ? <AccountSettings /> : null}
          {activeGroup.type === 'meta-preset' ? <MetaPresetSettings /> : null}
          {activeGroup.type === 'maintenance' ? <MaintenanceSettings /> : null}
          {activeGroup.type === 'system' && activeGroup.systemGroup ? (
            <SystemSettings
              activeGroup={activeGroup.systemGroup}
              schema={ctx.schema}
            />
          ) : null}
        </Scroll>
      </main>
    </SettingsActionBarContext.Provider>
  )
}

export default SettingsDetailRoute
