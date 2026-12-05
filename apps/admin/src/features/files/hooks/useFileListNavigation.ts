import { useCallback } from 'react'
import type { NavigateOptions } from 'react-router'
import { useLocation, useNavigate } from 'react-router'

export function useFileListNavigation(basePath: string) {
  const navigate = useNavigate()
  const { search } = useLocation()

  const closeDetail = useCallback(() => {
    navigate(`${basePath}${search}`)
  }, [basePath, navigate, search])

  const openItem = useCallback(
    (item: { id: string }, options?: NavigateOptions) => {
      navigate(`${basePath}/${encodeURIComponent(item.id)}${search}`, options)
    },
    [basePath, navigate, search],
  )

  return { closeDetail, openItem }
}
