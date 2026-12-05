import { createContext, useContext } from 'react'

import type { SearchDocumentAdminRow } from '~/api/search-index'
import type { ListAction } from '~/ui/list-actions'

export interface SearchIndexRouteContextValue {
  actions: ListAction<SearchDocumentAdminRow>[]
  isRebuilding: (id: string) => boolean
  onBack: () => void
  onRebuild: (row: SearchDocumentAdminRow) => void
}

export const SearchIndexRouteContext =
  createContext<SearchIndexRouteContextValue | null>(null)

export function useSearchIndexRouteContext(): SearchIndexRouteContextValue {
  const ctx = useContext(SearchIndexRouteContext)
  if (!ctx) {
    throw new Error(
      'useSearchIndexRouteContext must be used inside <SearchIndexRouteContext.Provider>',
    )
  }
  return ctx
}
