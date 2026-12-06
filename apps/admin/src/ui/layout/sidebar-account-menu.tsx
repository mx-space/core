import { useQuery, useQueryClient } from '@tanstack/react-query'
import {
  ChevronsUpDown,
  ExternalLink,
  LogOut,
  Monitor,
  Moon,
  Settings,
  Sun,
} from 'lucide-react'
import { useNavigate } from 'react-router'

import { getOwner } from '~/api/options'
import { WEB_URL } from '~/constants/env'
import { SESSION_WITH_LOGIN } from '~/constants/keys'
import { resetAllCollections } from '~/data/resource/collection'
import { useI18n } from '~/i18n'
import { SUPPORTED_LOCALES } from '~/i18n/resources'
import type { Locale, TranslationKey } from '~/i18n/types'
import type { ThemeMode } from '~/theme'
import { useThemeMode } from '~/theme'
import { DropdownMenu } from '~/ui/overlay/dropdown-menu'
import { SelectField } from '~/ui/primitives/select'
import { authClient } from '~/utils/authjs/auth'
import { cn } from '~/utils/cn'

const localeShortLabels = {
  'en-US': 'EN',
  'zh-CN': 'ZH',
} satisfies Record<Locale, string>
const themeModeLabelKeys = {
  dark: 'shell.theme.dark',
  light: 'shell.theme.light',
  system: 'shell.theme.system',
} satisfies Record<ThemeMode, TranslationKey>
const themeModeOptions: Array<{
  icon: typeof Sun
  value: ThemeMode
}> = [
  { icon: Sun, value: 'light' },
  { icon: Moon, value: 'dark' },
  { icon: Monitor, value: 'system' },
]

export function SidebarAccountMenu() {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const { locale, setLocale, t } = useI18n()
  const { setThemeMode, themeMode } = useThemeMode()
  const ownerQuery = useQuery({
    queryFn: getOwner,
    queryKey: ['shell', 'owner'],
    retry: false,
  })
  const owner = ownerQuery.data
  const ownerName =
    owner?.name || owner?.username || owner?.handle || t('shell.owner.fallback')
  const ownerContact = owner?.mail || owner?.email || owner?.username

  const handleLogout = async () => {
    await authClient.signOut()
    sessionStorage.removeItem(SESSION_WITH_LOGIN)
    queryClient.clear()
    resetAllCollections()
    navigate('/login', { replace: true })
  }

  return (
    <DropdownMenu>
      <DropdownMenu.Trigger
        className="outline-hidden flex h-10 w-full min-w-0 items-center gap-2.5 rounded-sm px-1.5 text-left transition-colors hover:bg-black/[0.03] focus-visible:ring-[3px] focus-visible:ring-accent/15 data-[popup-open]:bg-black/[0.05] dark:hover:bg-white/[0.035] dark:data-[popup-open]:bg-white/[0.06]"
        title={ownerName}
        type="button"
      >
        {owner?.avatar ? (
          <img
            alt=""
            className="size-7 shrink-0 rounded-xs object-cover"
            decoding="async"
            src={owner.avatar}
          />
        ) : (
          <span className="flex size-7 shrink-0 items-center justify-center rounded-xs bg-surface-inset text-sm font-medium text-fg-muted">
            {ownerName.slice(0, 1).toUpperCase()}
          </span>
        )}
        <span className="grid min-w-0 flex-1">
          <span className="truncate text-sm font-medium text-fg">
            {ownerName}
          </span>
          {ownerContact ? (
            <span className="truncate text-xs text-fg-subtle">
              {ownerContact}
            </span>
          ) : null}
        </span>
        <ChevronsUpDown
          aria-hidden="true"
          className="size-3.5 shrink-0 text-fg-subtle"
        />
      </DropdownMenu.Trigger>
      <DropdownMenu.Content className="w-64" side="top" sideOffset={8}>
        <DropdownMenu.Item onClick={() => navigate('/setting?group=user')}>
          <Settings aria-hidden="true" className="size-4" />
          {t('ui.layout.accountSettings')}
        </DropdownMenu.Item>
        <DropdownMenu.Item
          render={
            <a href={WEB_URL} rel="noreferrer" target="_blank">
              <ExternalLink aria-hidden="true" className="size-4" />
              {t('common.openMainSite')}
            </a>
          }
        />
        <DropdownMenu.Separator />
        <div className="flex items-center justify-between gap-2 px-2 py-1.5">
          <span className="shrink-0 text-xs text-fg-muted">
            {t('ui.layout.preferences.theme')}
          </span>
          <div
            aria-label={t('shell.theme.label')}
            className="grid shrink-0 grid-cols-3 gap-0.5 rounded-sm bg-surface-inset p-0.5"
            role="group"
          >
            {themeModeOptions.map((option) => {
              const Icon = option.icon
              const active = option.value === themeMode

              return (
                <button
                  aria-label={t(themeModeLabelKeys[option.value])}
                  className={cn(
                    'inline-flex size-6 items-center justify-center rounded-sm text-fg-muted transition-colors hover:text-fg',
                    active ? 'shadow-xs bg-surface-card text-fg' : null,
                  )}
                  key={option.value}
                  onClick={() => setThemeMode(option.value)}
                  title={t(themeModeLabelKeys[option.value])}
                  type="button"
                >
                  <Icon aria-hidden="true" className="size-3.5" />
                </button>
              )
            })}
          </div>
        </div>
        <div className="flex items-center justify-between gap-2 px-2 py-1.5">
          <span className="shrink-0 text-xs text-fg-muted">
            {t('ui.layout.preferences.language')}
          </span>
          <div className="w-20 shrink-0">
            <SelectField
              aria-label={t('shell.locale.label')}
              onValueChange={setLocale}
              options={SUPPORTED_LOCALES.map((value) => ({
                label: localeShortLabels[value],
                value,
              }))}
              popupClassName="text-xs"
              triggerClassName="h-6 border-transparent bg-transparent px-1.5 text-xs font-medium text-fg-muted shadow-none hover:bg-surface-inset"
              value={locale}
            />
          </div>
        </div>
        <DropdownMenu.Separator />
        <DropdownMenu.Item danger onClick={() => void handleLogout()}>
          <LogOut aria-hidden="true" className="size-4" />
          {t('shell.logout')}
        </DropdownMenu.Item>
      </DropdownMenu.Content>
    </DropdownMenu>
  )
}
