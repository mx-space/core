import { useCallback } from 'react'
import { useSearchParams } from 'react-router'

const SEARCH_PARAM = 'q'

export function useSnippetsListSearch() {
  const [searchParams, setSearchParams] = useSearchParams()
  const search = searchParams.get(SEARCH_PARAM) ?? ''
  const listSearch = searchParams.toString()

  const setSearch = useCallback(
    (value: string) => {
      setSearchParams(
        (current) => {
          const next = new URLSearchParams(current)
          if (value) next.set(SEARCH_PARAM, value)
          else next.delete(SEARCH_PARAM)
          return next
        },
        { replace: true },
      )
    },
    [setSearchParams],
  )

  const withListSearch = useCallback(
    (path: string) => (listSearch ? `${path}?${listSearch}` : path),
    [listSearch],
  )

  return { search, setSearch, withListSearch }
}
