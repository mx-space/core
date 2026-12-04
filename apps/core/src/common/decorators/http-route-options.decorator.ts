import { SetMetadata } from '@nestjs/common'
import type { NodeRequest, NodeResponse } from '@nestjs/platform-node'

export const HTTP_ROUTE_OPTIONS = Symbol('mx-space.http-route-options')

export interface HttpBodyError extends Error {
  statusCode?: number
  type?: string
}

export interface HttpRouteOptions {
  mediaTypes?: readonly string[]
  bodyLimit?: number
  rawBody?: boolean
  errorHandler?: (
    error: HttpBodyError,
    request: NodeRequest,
    response: NodeResponse,
  ) => unknown
}

export const WithHttpRouteOptions = (options: HttpRouteOptions) =>
  SetMetadata(HTTP_ROUTE_OPTIONS, options)
