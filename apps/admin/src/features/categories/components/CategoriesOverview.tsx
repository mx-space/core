import type { CategoryEntity } from '~/data/resources/category'
import { useI18n } from '~/i18n'
import type { TagModel } from '~/models/category'
import { Scroll } from '~/ui/primitives/scroll'

import type { SelectedItem } from '../types/categories'

const TOP_TAG_LIMIT = 16

export function CategoriesOverview(props: {
  categories: CategoryEntity[]
  onSelect: (item: SelectedItem) => void
  tags: TagModel[]
}) {
  const { t } = useI18n()
  const sortedCategories = [...props.categories].sort(
    (a, b) => (b.count ?? 0) - (a.count ?? 0),
  )
  const totalPosts = props.categories.reduce(
    (sum, category) => sum + (category.count ?? 0),
    0,
  )
  const maxCount = sortedCategories[0]?.count ?? 0
  const topTags = [...props.tags]
    .sort((a, b) => b.count - a.count)
    .slice(0, TOP_TAG_LIMIT)

  const stats = [
    {
      label: t('categories.section.categories'),
      value: props.categories.length,
    },
    { label: t('categories.section.tags'), value: props.tags.length },
    { label: t('posts.title'), value: totalPosts },
  ]

  return (
    <Scroll className="h-full min-h-0">
      <div className="mx-auto flex max-w-2xl flex-col gap-6 p-8">
        <div className="flex flex-wrap gap-x-8 gap-y-2">
          {stats.map((stat) => (
            <span className="flex items-baseline gap-2" key={stat.label}>
              <span className="text-xs text-fg-muted">{stat.label}</span>
              <span className="text-2xl font-semibold tabular-nums text-fg">
                {stat.value}
              </span>
            </span>
          ))}
        </div>

        {sortedCategories.length > 0 ? (
          <section className="flex flex-col gap-2">
            <h3 className="text-sm font-semibold text-fg">
              {t('categories.overview.distribution')}
            </h3>
            <div className="flex flex-col">
              {sortedCategories.map((category) => (
                <button
                  className="grid grid-cols-[8rem_minmax(0,1fr)_3rem] items-center gap-3 rounded-sm px-2 py-1.5 text-left text-sm transition-colors hover:bg-surface-inset"
                  key={category.id}
                  onClick={() =>
                    props.onSelect({ id: category.id, kind: 'category' })
                  }
                  type="button"
                >
                  <span className="truncate text-fg">{category.name}</span>
                  <span className="h-1.5 overflow-hidden rounded-full bg-surface-inset">
                    <span
                      className="block h-full rounded-full bg-accent"
                      style={{
                        width: maxCount
                          ? `${((category.count ?? 0) / maxCount) * 100}%`
                          : '0%',
                      }}
                    />
                  </span>
                  <span className="text-right text-xs tabular-nums text-fg-subtle">
                    {category.count ?? 0}
                  </span>
                </button>
              ))}
            </div>
          </section>
        ) : null}

        {topTags.length > 0 ? (
          <section className="flex flex-col gap-2">
            <h3 className="text-sm font-semibold text-fg">
              {t('categories.overview.topTags')}
            </h3>
            <div className="flex flex-wrap gap-1.5">
              {topTags.map((tag) => (
                <button
                  className="inline-flex h-7 items-center gap-1.5 rounded-sm border border-border bg-surface-card px-2 text-xs text-fg-muted transition-colors hover:bg-surface-inset hover:text-fg"
                  key={tag.name}
                  onClick={() =>
                    props.onSelect({ kind: 'tag', name: tag.name })
                  }
                  type="button"
                >
                  {tag.name}
                  <span className="tabular-nums text-fg-subtle">
                    {tag.count}
                  </span>
                </button>
              ))}
            </div>
          </section>
        ) : null}
      </div>
    </Scroll>
  )
}
