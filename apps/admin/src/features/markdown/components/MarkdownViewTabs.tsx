import { useI18n } from '~/i18n'
import { TabList } from '~/ui/patterns/TabList'

export type MarkdownView = 'export' | 'import'

interface MarkdownViewTabsProps {
  onChange: (next: MarkdownView) => void
  value: MarkdownView
}

export function MarkdownViewTabs(props: MarkdownViewTabsProps) {
  const { t } = useI18n()

  return (
    <TabList<MarkdownView>
      activeKey={props.value}
      ariaLabel={t('routes.markdown.title')}
      items={[
        { key: 'import', label: t('markdown.import.tabLabel') },
        { key: 'export', label: t('markdown.export.tabLabel') },
      ]}
      onSelect={props.onChange}
    />
  )
}
