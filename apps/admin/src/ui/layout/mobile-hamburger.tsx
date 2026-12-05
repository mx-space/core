import { Menu } from 'lucide-react'

import { useI18n } from '~/i18n'
import { useShellNav } from '~/ui/layout/shell-nav-context'
import { cn } from '~/utils/cn'

interface MobileHamburgerProps {
  className?: string
}

export function MobileHamburger(props: MobileHamburgerProps) {
  const shellNav = useShellNav()
  const { t } = useI18n()
  if (!shellNav) return null

  return (
    <button
      aria-label={t('common.openNavigation')}
      className={cn(
        'inline-flex size-9 shrink-0 items-center justify-center rounded-sm text-fg-subtle transition-colors hover:bg-surface-inset hover:text-fg lg:hidden',
        props.className,
      )}
      onClick={() => shellNav.toggle()}
      type="button"
    >
      <Menu aria-hidden="true" className="size-4" />
    </button>
  )
}
