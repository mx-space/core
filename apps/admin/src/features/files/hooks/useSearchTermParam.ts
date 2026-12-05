import { useCallback } from 'react'
import { useSearchParams } from 'react-router'

export function useSearchTermParam(key = 'q') {
  const [searchParams, setSearchParams] = useSearchParams()
  const value = searchParams.get(key) ?? ''

  const setValue = useCallback(
    (next: string) => {
      setSearchParams(
        (current) => {
          const params = new URLSearchParams(current)
          if (next) params.set(key, next)
          else params.delete(key)
          return params
        },
        { replace: true },
      )
    },
    [key, setSearchParams],
  )

  return [value, setValue] as const
}
