import type { SayModel, SayResponse } from '~/models/say'

import { createCrudApi } from './crud'

export interface SayInput {
  author?: string
  source?: string
  text: string
}

const saysApi = createCrudApi<
  SayModel,
  SayInput,
  Partial<SayInput>,
  SayResponse,
  { page: number; size: number }
>('/says')

export const getSays = (params: { page: number; size: number }) =>
  saysApi.list(params)
export const createSay = saysApi.create
export const updateSay = saysApi.update
export const deleteSay = saysApi.remove
