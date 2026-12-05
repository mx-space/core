import type { ProjectModel, ProjectResponse } from '~/models/project'

import { createCrudApi } from './crud'

export interface ProjectInput {
  avatar?: string
  description: string
  docUrl?: string
  images?: string[]
  name: string
  previewUrl?: string
  projectUrl?: string
  text: string
}

const projectsApi = createCrudApi<
  ProjectModel,
  ProjectInput,
  Partial<ProjectInput>,
  ProjectResponse,
  { page: number; size: number }
>('/projects')

export const getProjects = (params: { page: number; size: number }) =>
  projectsApi.list(params)
export const getProject = projectsApi.getById
export const createProject = projectsApi.create
export const updateProject = projectsApi.update
export const deleteProject = projectsApi.remove
