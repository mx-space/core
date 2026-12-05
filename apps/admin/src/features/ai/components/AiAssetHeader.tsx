import { LayoutGrid } from 'lucide-react'
import { useLocation, useNavigate } from 'react-router'

import { useI18n } from '~/i18n'
import type { TranslationKey } from '~/i18n/types'
import type { HeaderAction } from '~/ui/layout/page-layout'
import { PageHeader } from '~/ui/layout/page-layout'
import { PageTabRow } from '~/ui/layout/page-tab-row'
import { TabList } from '~/ui/patterns/TabList'

type AiAssetTab = 'insights' | 'overview' | 'summary' | 'translation' | 'tts'

const tabs: { key: AiAssetTab; labelKey: TranslationKey }[] = [
  { key: 'overview', labelKey: 'ai.assetTab.all' },
  { key: 'summary', labelKey: 'routes.aiSummary.title' },
  { key: 'insights', labelKey: 'routes.aiInsights.title' },
  { key: 'translation', labelKey: 'routes.aiTranslation.title' },
  { key: 'tts', labelKey: 'routes.aiTts.title' },
]

export function AiAssetHeader(props: { actions?: HeaderAction[] }) {
  const { t } = useI18n()
  const location = useLocation()
  const navigate = useNavigate()
  const [, , segment, articleId] = location.pathname.split('/')
  const active =
    tabs.find((tab) => tab.key === segment)?.key ?? ('overview' as const)

  return (
    <>
      <PageHeader
        actions={props.actions}
        icon={<LayoutGrid aria-hidden="true" className="size-3.5" />}
        title={t('routes.aiOverview.title')}
      />
      <PageTabRow>
        <TabList
          activeKey={active}
          ariaLabel={t('routes.aiOverview.title')}
          items={tabs.map((tab) => ({ key: tab.key, label: t(tab.labelKey) }))}
          onSelect={(key) =>
            navigate(articleId ? `/ai/${key}/${articleId}` : `/ai/${key}`)
          }
        />
      </PageTabRow>
    </>
  )
}
