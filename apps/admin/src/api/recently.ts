import type { RecentlyModel } from '~/models/recently'

import { createCrudApi } from './crud'

export interface RecentlyInput {
  content: string
}

export interface RecentlyListParams {
  [key: string]: boolean | number | string | undefined
  after?: string
  before?: string
  size?: number
}

const recentlyApi = createCrudApi<
  RecentlyModel,
  RecentlyInput,
  RecentlyInput,
  RecentlyModel[],
  RecentlyListParams
>('/recently')

export const getRecentlyList = (params: RecentlyListParams = {}) =>
  recentlyApi.list(params)
export const createRecently = recentlyApi.create
export const updateRecently = recentlyApi.update
export const deleteRecently = recentlyApi.remove
