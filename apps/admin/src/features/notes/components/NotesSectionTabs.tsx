import { RouteTabs } from '~/features/_shared/components/route-tabs'
import { useI18n } from '~/i18n'

export function NotesSectionTabs(props: { active: 'notes' | 'topics' }) {
  const { t } = useI18n()
  return (
    <RouteTabs
      activeKey={props.active}
      items={[
        { key: 'notes', label: t('notes.title'), to: '/notes' },
        { key: 'topics', label: t('routes.topics.title'), to: '/notes/topic' },
      ]}
    />
  )
}
