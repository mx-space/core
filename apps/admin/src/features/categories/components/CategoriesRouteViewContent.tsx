import { FolderOpen, Plus } from 'lucide-react'
import { useCallback, useMemo } from 'react'
import { useNavigate, useParams } from 'react-router'

import type { CategoryEntity } from '~/data/resources/category'
import { PostsSectionTabs } from '~/features/posts/components/PostsSectionTabs'
import { useI18n } from '~/i18n'
import { confirmDialog } from '~/ui/feedback/confirm'
import { MasterDetailShell } from '~/ui/layout/master-detail-shell'
import { PageHeader } from '~/ui/layout/page-layout'
import { PageTabRow } from '~/ui/layout/page-tab-row'
import { EmptyState } from '~/ui/patterns/EmptyState'
import { Button } from '~/ui/primitives/button'
import { Scroll } from '~/ui/primitives/scroll'

import { useCategoriesList } from '../hooks/use-categories-list'
import { useCategoryMutations } from '../hooks/use-category-mutations'
import type { CategoryFormMode, SelectedItem } from '../types/categories'
import { CategoriesOverview } from './CategoriesOverview'
import { CategoriesRouteContext } from './categories-route-context'
import { presentCategoryForm } from './CategoryFormModal'
import { CategoryRow } from './CategoryRow'
import { EmptyList } from './EmptyList'
import { ListSection } from './ListSection'
import { TagRow } from './TagRow'

function encodeTarget(item: SelectedItem): string {
  if (item.kind === 'category') return `c-${item.id}`
  return `t-${encodeURIComponent(item.name)}`
}

function decodeTarget(raw: string | undefined): SelectedItem | null {
  if (!raw) return null
  if (raw.startsWith('c-')) return { id: raw.slice(2), kind: 'category' }
  if (raw.startsWith('t-')) {
    return { kind: 'tag', name: decodeURIComponent(raw.slice(2)) }
  }
  return { id: raw, kind: 'category' }
}

export function CategoriesRouteViewContent() {
  const { t } = useI18n()
  const navigate = useNavigate()
  const params = useParams<{ id?: string }>()
  const selectedItem = decodeTarget(params.id)

  const { categories, categoriesQuery, tags, tagsQuery } = useCategoriesList()

  const closeDetail = useCallback(() => {
    navigate('/posts/category')
  }, [navigate])

  const { deleteMutation, invalidateCategories } = useCategoryMutations({
    onAfterDeleteSuccess: () => {
      closeDetail()
    },
  })

  const selectItem = useCallback(
    (item: SelectedItem) => {
      navigate(`/posts/category/${encodeTarget(item)}`)
    },
    [navigate],
  )

  const openForm = useCallback(
    async (mode: CategoryFormMode) => {
      const category = await presentCategoryForm(mode)
      if (category) {
        navigate(
          `/posts/category/${encodeTarget({
            id: category.id,
            kind: 'category',
          })}`,
        )
        await invalidateCategories()
      }
    },
    [invalidateCategories, navigate],
  )

  const routeContextValue = useMemo(
    () => ({
      deleting: deleteMutation.isPending,
      onBack: closeDetail,
      onDelete: async (category: CategoryEntity) => {
        const ok = await confirmDialog({
          destructive: true,
          title: t('categories.confirmDelete', { name: category.name }),
        })
        if (ok) deleteMutation.mutate(category.id)
      },
      onEdit: (category: CategoryEntity) =>
        void openForm({ category, kind: 'edit' }),
    }),
    [closeDetail, deleteMutation, openForm, t],
  )

  const loaded = !categoriesQuery.isLoading && !tagsQuery.isLoading
  const isEmpty = loaded && categories.length === 0 && tags.length === 0
  const createCategory = () => void openForm({ kind: 'create' })

  return (
    <CategoriesRouteContext.Provider value={routeContextValue}>
      <MasterDetailShell
        empty={
          isEmpty ? (
            <div className="flex h-full items-center justify-center px-4">
              <EmptyState
                action={
                  <Button
                    onClick={createCategory}
                    type="button"
                    variant="secondary"
                  >
                    {t('categories.list.create')}
                  </Button>
                }
                icon={FolderOpen}
                title={t('categories.empty.title')}
              />
            </div>
          ) : undefined
        }
        emptyDetail={
          <CategoriesOverview
            categories={categories}
            onSelect={selectItem}
            tags={tags}
          />
        }
        header={
          <>
            <PageHeader
              actions={[
                {
                  icon: Plus,
                  kind: 'button',
                  label: t('categories.action.new'),
                  onClick: createCategory,
                  primary: true,
                },
              ]}
              count={categories.length}
            />
            <PageTabRow>
              <PostsSectionTabs active="categories" />
            </PageTabRow>
          </>
        }
        list={
          <Scroll className="h-full min-h-0">
            <ListSection
              count={categories.length}
              loading={categoriesQuery.isLoading}
              title={t('categories.section.categories')}
            >
              {categories.length === 0 && !categoriesQuery.isLoading ? (
                <EmptyList label={t('categories.list.emptyCategories')} />
              ) : (
                categories.map((category) => (
                  <CategoryRow
                    category={category}
                    key={category.id}
                    onSelect={() =>
                      selectItem({ id: category.id, kind: 'category' })
                    }
                    selected={
                      selectedItem?.kind === 'category' &&
                      selectedItem.id === category.id
                    }
                  />
                ))
              )}
            </ListSection>

            <ListSection
              count={tags.length}
              loading={tagsQuery.isLoading}
              title={t('categories.section.tags')}
            >
              {tags.length === 0 && !tagsQuery.isLoading ? (
                <EmptyList label={t('categories.list.emptyTags')} />
              ) : (
                tags.map((tag) => (
                  <TagRow
                    key={tag.name}
                    onSelect={() => selectItem({ kind: 'tag', name: tag.name })}
                    selected={
                      selectedItem?.kind === 'tag' &&
                      selectedItem.name === tag.name
                    }
                    tag={tag}
                  />
                ))
              )}
            </ListSection>
          </Scroll>
        }
      />
    </CategoriesRouteContext.Provider>
  )
}
