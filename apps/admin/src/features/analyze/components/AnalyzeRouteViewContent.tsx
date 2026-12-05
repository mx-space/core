import { useQuery } from '@tanstack/react-query'
import { useMemo, useState } from 'react'
import { useSearchParams } from 'react-router'

import { getAnalyzeAggregate } from '~/api/analyze'
import { useI18n } from '~/i18n'
import { InsightsContent } from '~/features/insights/components/InsightsContent'
import { adminQueryKeys } from '~/query/keys'
import { AppPage, PageHeader } from '~/ui/layout/page-layout'
import { PageTabRow } from '~/ui/layout/page-tab-row'
import { TabList } from '~/ui/patterns/TabList'
import { Scroll } from '~/ui/primitives/scroll'

import type { TimeRange } from '../types/analyze'
import { getTimeWindow } from '../utils/analyze'
import type { AnalyzeTab } from '../utils/analyze-tab'
import { parseAnalyzeTab } from '../utils/analyze-tab'
import { AnalyzeActions } from './blocks/AnalyzeActions'
import { AnalyzeActivityPanel } from './blocks/AnalyzeActivityPanel'
import { AnalyzeDevicesPanel } from './blocks/AnalyzeDevicesPanel'
import { AnalyzeHeroPanel } from './blocks/AnalyzeHeroPanel'
import { AnalyzePathsPanel } from './blocks/AnalyzePathsPanel'
import { AnalyzeRankPanel } from './blocks/AnalyzeRankPanel'
import { AnalyzeRecordsDrawer } from './blocks/AnalyzeRecordsDrawer'
import { AnalyzeSourcesPanel } from './blocks/AnalyzeSourcesPanel'

export function AnalyzeRouteViewContent() {
  const { t } = useI18n()
  const [searchParams, setSearchParams] = useSearchParams()
  const tab = parseAnalyzeTab(searchParams.get('tab'))
  const selectTab = (next: AnalyzeTab) =>
    setSearchParams(
      (current) => {
        const params = new URLSearchParams(current)
        if (next === 'visits') params.delete('tab')
        else params.set('tab', next)
        return params
      },
      { replace: true },
    )
  const [timeRange, setTimeRange] = useState<TimeRange>('7d')
  const [recordsOpen, setRecordsOpen] = useState(false)
  const timeWindow = useMemo(() => getTimeWindow(timeRange), [timeRange])

  const aggregateQuery = useQuery({
    queryFn: getAnalyzeAggregate,
    queryKey: adminQueryKeys.analyze.aggregate(),
  })

  const aggregate = aggregateQuery.data

  return (
    <AppPage>
      <PageHeader />
      <PageTabRow
        trailing={
          tab === 'visits' ? (
            <AnalyzeActions
              onOpenRecords={() => setRecordsOpen(true)}
              onRangeChange={setTimeRange}
              range={timeRange}
            />
          ) : null
        }
      >
        <TabList
          activeKey={tab}
          ariaLabel={t('routes.analyze.title')}
          items={[
            { key: 'visits', label: t('analyze.tab.visits') },
            { key: 'content', label: t('analyze.tab.content') },
          ]}
          onSelect={selectTab}
        />
      </PageTabRow>

      {tab === 'content' ? (
        <InsightsContent />
      ) : (
        <Scroll className="min-h-0 flex-1" innerClassName="space-y-6 p-4">
          <AnalyzeHeroPanel
            aggregate={aggregate}
            isLoading={aggregateQuery.isLoading}
            range={timeRange}
          />
          <div className="grid gap-6 xl:grid-cols-2">
            <AnalyzePathsPanel
              aggregate={aggregate}
              isLoading={aggregateQuery.isLoading}
            />
            <AnalyzeSourcesPanel window={timeWindow} />
          </div>
          <AnalyzeDevicesPanel window={timeWindow} />
          <div className="grid gap-6 xl:grid-cols-2">
            <AnalyzeRankPanel window={timeWindow} />
            <AnalyzeActivityPanel />
          </div>
        </Scroll>
      )}

      <AnalyzeRecordsDrawer
        onClose={() => setRecordsOpen(false)}
        open={recordsOpen}
      />
    </AppPage>
  )
}
