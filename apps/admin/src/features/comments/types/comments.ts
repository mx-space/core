import type { CommentModel } from '~/models/comment'

export interface DeviceInfo {
  isMobile: boolean
  label: string
}

export type CommentDensity = 'compact' | 'cozy' | 'rich'

export type CommentWithReader = CommentModel & { readerId?: string | null }
