import { RouteTabs } from '~/features/_shared/components/route-tabs'
import { useI18n } from '~/i18n'

export function PostsSectionTabs(props: { active: 'categories' | 'posts' }) {
  const { t } = useI18n()
  return (
    <RouteTabs
      activeKey={props.active}
      items={[
        { key: 'posts', label: t('posts.title'), to: '/posts' },
        {
          key: 'categories',
          label: t('routes.categories.title'),
          to: '/posts/category',
        },
      ]}
    />
  )
}
