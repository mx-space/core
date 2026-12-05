import { useQuery } from '@tanstack/react-query'

export function useFileDetail<T>(options: {
  cached: T | undefined
  id: string | undefined
  queryFn: () => Promise<T | undefined>
  queryKey: readonly unknown[]
}) {
  const needsFetch = Boolean(options.id) && options.cached === undefined
  const query = useQuery({
    enabled: needsFetch,
    queryFn: async () => (await options.queryFn()) ?? null,
    queryKey: options.queryKey,
    retry: false,
  })
  return {
    item: options.cached ?? query.data ?? undefined,
    loading: needsFetch && query.isLoading,
  }
}
