import type { PaginateResult } from '~/models/base'
import type { NoteModel } from '~/models/note'
import type { TopicModel } from '~/models/topic'

import { createCrudApi } from './crud'
import { getJson, patchJson } from './http'

export interface GetTopicsParams {
  page?: number
  size?: number
}

export interface CreateTopicData {
  description?: string
  icon?: string
  introduce: string
  name: string
  slug: string
}

export type UpdateTopicData = Partial<CreateTopicData>

const topicsApi = createCrudApi<
  TopicModel,
  CreateTopicData,
  UpdateTopicData,
  PaginateResult<TopicModel>,
  GetTopicsParams
>('/topics')

export const getTopics = (params: GetTopicsParams = {}) =>
  topicsApi.list(params)
export const getTopic = topicsApi.getById
export const createTopic = topicsApi.create
export const updateTopic = topicsApi.update
export const deleteTopic = topicsApi.remove

export function patchTopic(id: string, data: Partial<TopicModel>) {
  return patchJson<TopicModel, Partial<TopicModel>>(`/topics/${id}`, data)
}

export function getNotesByTopic(
  topicId: string,
  params: { page?: number; size?: number } = {},
) {
  return getJson<PaginateResult<Partial<NoteModel>>>(
    `/notes/topics/${topicId}`,
    {
      page: params.page,
      size: params.size,
    },
  )
}
