import { useEffect, useMemo, useState } from 'react'
import type { ExportConfig } from '../../types/markdown'

import { useI18n } from '~/i18n'
import { Badge } from '~/ui/primitives/badge'
import { Scroll } from '~/ui/primitives/scroll'

import { ExportOptionsGrid } from './ExportOptionsGrid'
import { ExportTrigger } from './ExportTrigger'

const CONFIG_STORAGE_KEY = 'markdown.export.config'

const DEFAULT_CONFIG: ExportConfig = {
  filenameSlug: false,
  includeYAMLHeader: true,
  titleBigTitle: false,
  withMetaJson: true,
}

function readConfig(): ExportConfig {
  if (typeof window === 'undefined') return DEFAULT_CONFIG
  try {
    const raw = window.localStorage.getItem(CONFIG_STORAGE_KEY)
    if (!raw) return DEFAULT_CONFIG
    const parsed = JSON.parse(raw) as Partial<ExportConfig>
    return { ...DEFAULT_CONFIG, ...parsed }
  } catch {
    return DEFAULT_CONFIG
  }
}

export function ExportPanel() {
  const { t } = useI18n()
  const [config, setConfig] = useState<ExportConfig>(() => readConfig())

  useEffect(() => {
    try {
      window.localStorage.setItem(CONFIG_STORAGE_KEY, JSON.stringify(config))
    } catch {
      // ignore quota / disabled storage
    }
  }, [config])

  const enabledCount = useMemo(
    () => Object.values(config).filter(Boolean).length,
    [config],
  )

  return (
    <section className="flex min-h-0 flex-1 flex-col">
      <Scroll className="flex-1">
        <div className="mx-auto max-w-2xl px-6 py-8">
          <div className="mb-4 flex items-center justify-between gap-3">
            <h2 className="text-sm font-semibold text-fg">
              {t('markdown.export.openHint')}
            </h2>
            <Badge className="tabular-nums" size="sm">
              {t('markdown.export.enabledCount', { count: enabledCount })}
            </Badge>
          </div>
          <ExportOptionsGrid onChange={setConfig} value={config} />
          <div className="mt-6 flex justify-end border-t border-border pt-4">
            <ExportTrigger config={config} />
          </div>
        </div>
      </Scroll>
    </section>
  )
}
