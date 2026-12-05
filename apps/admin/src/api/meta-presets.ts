import type {
  CreateMetaPresetDto,
  MetaPresetField,
  MetaPresetScope,
  UpdateMetaPresetDto,
} from '~/models/meta-preset'

import { createCrudApi } from './crud'
import { putJson } from './http'

export interface MetaPresetQueryParams {
  enabledOnly?: boolean
  scope?: MetaPresetScope
}

const metaPresetsApi = createCrudApi<
  MetaPresetField,
  CreateMetaPresetDto,
  UpdateMetaPresetDto,
  MetaPresetField[],
  MetaPresetQueryParams
>('/meta-presets', { updateMethod: 'PATCH' })

export const getMetaPresets = metaPresetsApi.list
export const getMetaPreset = metaPresetsApi.getById
export const createMetaPreset = metaPresetsApi.create
export const updateMetaPreset = metaPresetsApi.update
export const deleteMetaPreset = metaPresetsApi.remove

export function updateMetaPresetOrder(ids: string[]) {
  return putJson<MetaPresetField[], { ids: string[] }>('/meta-presets/order', {
    ids,
  })
}
