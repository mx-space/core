import {
  deleteJson,
  getJson,
  patchJson,
  postJson,
  putJson,
  type QueryParams,
} from './http'

export interface CrudApiOptions {
  /** HTTP method used for `update`. Defaults to `'PUT'`. */
  updateMethod?: 'PATCH' | 'PUT'
}

/**
 * Lightweight factory for standard REST CRUD resource endpoints in the admin
 * client, avoiding repeated `getJson`/`postJson`/`putJson`/`deleteJson`
 * wrappers across simple resources.
 */
export function createCrudApi<
  TModel,
  TCreate = Partial<TModel>,
  TUpdate = Partial<TCreate>,
  TListResponse = TModel[],
  TListParams extends object = QueryParams,
>(basePath: string, options: CrudApiOptions = {}) {
  const updateFn = options.updateMethod === 'PATCH' ? patchJson : putJson

  return {
    list(params?: TListParams) {
      return getJson<TListResponse>(basePath, params as QueryParams | undefined)
    },
    getById(id: string) {
      return getJson<TModel>(`${basePath}/${id}`)
    },
    create(data: TCreate) {
      return postJson<TModel, TCreate>(basePath, data)
    },
    update(id: string, data: TUpdate) {
      return updateFn<TModel, TUpdate>(`${basePath}/${id}`, data)
    },
    remove(id: string) {
      return deleteJson<void>(`${basePath}/${id}`)
    },
  }
}
