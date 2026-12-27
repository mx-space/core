import { Search } from 'lucide-react'

import type { SearchIndexRefType } from '~/api/search-index'
import { useI18n } from '~/i18n'
import { PageTabRow } from '~/ui/layout/page-tab-row'
import { TabList } from '~/ui/patterns/TabList'
import { TextInput } from '~/ui/primitives/text-field'

import { refTypeTabKeys } from '../constants'

type RefTypeTab = SearchIndexRefType | 'all'

export function SearchIndexTabRow(props: {
  keywordInput: string
  langFilter: string
  onKeywordInput: (value: string) => void
  onLangFilter: (value: string) => void
  onRefType: (value: SearchIndexRefType | '') => void
  refType: SearchIndexRefType | ''
}) {
  const { t } = useI18n()
  const items = refTypeTabKeys.map((option) => ({
    key: (option.value || 'all') as RefTypeTab,
    label: t(option.labelKey),
  }))

  return (
    <PageTabRow
      trailingClassName="phone:basis-full"
      trailing={
        <>
          <div className="w-28 shrink-0">
            <TextInput
              aria-label={t('searchIndex.filter.langPlaceholder')}
              controlClassName="h-8"
              onChange={props.onLangFilter}
              placeholder={t('searchIndex.filter.langPlaceholder')}
              value={props.langFilter}
            />
          </div>
          <div className="relative w-56 min-w-0 phone:w-auto phone:flex-1">
            <Search
              aria-hidden="true"
              className="pointer-events-none absolute left-2.5 top-1/2 z-10 size-3.5 -translate-y-1/2 text-fg-subtle"
            />
            <TextInput
              aria-label={t('searchIndex.search.placeholder')}
              controlClassName="h-8 pl-8"
              onChange={props.onKeywordInput}
              placeholder={t('searchIndex.search.placeholder')}
              value={props.keywordInput}
            />
          </div>
        </>
      }
    >
      <TabList
        activeKey={(props.refType || 'all') as RefTypeTab}
        ariaLabel={t('searchIndex.filter.typeAria')}
        items={items}
        onSelect={(key) => props.onRefType(key === 'all' ? '' : key)}
      />
    </PageTabRow>
  )
}
