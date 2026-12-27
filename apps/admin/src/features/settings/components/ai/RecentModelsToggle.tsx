import { useAtom } from 'jotai'
import { Clock3 } from 'lucide-react'

import { useI18n } from '~/i18n'
import { cn } from '~/utils/cn'

import { recentModelsOnlyAtom } from '../../utils/model-release'

export function RecentModelsToggle({ className }: { className?: string }) {
  const { t } = useI18n()
  const [recentOnly, setRecentOnly] = useAtom(recentModelsOnlyAtom)
  return (
    <button
      aria-pressed={recentOnly}
      className={cn(
        'inline-flex h-6 shrink-0 items-center gap-1 rounded-sm px-1.5 text-xs transition-colors',
        recentOnly
          ? 'bg-accent/10 text-accent'
          : 'text-fg-subtle hover:bg-surface-inset hover:text-fg',
        className,
      )}
      onClick={() => setRecentOnly(!recentOnly)}
      // Keep focus in the search input so the list stays open and typeable.
      onMouseDown={(event) => event.preventDefault()}
      title={t('settings.ai.models.recentOnlyHint')}
      type="button"
    >
      <Clock3 aria-hidden="true" className="size-3.5" />
      {t('settings.ai.models.recentOnly')}
    </button>
  )
}
