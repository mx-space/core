import type { NodeResponse, NodeRequest } from '@nestjs/platform-node'

import type { SessionUser } from '~/modules/auth/auth.types'

export type AdapterRequest = NodeRequest & { method: string; url: string } & (
    | {
        isGuest: true
        isAuthenticated: false
      }
    | {
        user: SessionUser
        token: string
        isGuest: false
        isAuthenticated: true
      }
  ) &
  Record<string, any>
export type AdapterResponse = NodeResponse & Record<string, any>
