import type { PaginateResult } from '~/models/base'
import type { PageModel } from '~/models/page'

import { createCrudApi } from './crud'
import { patchJson } from './http'

export interface GetPagesParams {
  page?: number
  size?: number
}

const pagesApi = createCrudApi<
  PageModel,
  never,
  never,
  PaginateResult<PageModel>,
  GetPagesParams
>('/pages')

export const getPages = (params: GetPagesParams = {}) => pagesApi.list(params)
export const getPageById = pagesApi.getById
export const deletePage = pagesApi.remove

export function reorderPages(seq: Array<{ id: string; order: number }>) {
  return patchJson<void, { seq: Array<{ id: string; order: number }> }>(
    '/pages/reorder',
    { seq },
  )
}
