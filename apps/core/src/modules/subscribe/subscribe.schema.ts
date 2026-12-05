import { z } from 'zod'

import { BasicPagerSchema } from '~/shared/dto/pager.dto'

import { SubscribeTypeToBitMap } from './subscribe.constant'

const subscribeTypeKeys = Object.keys(SubscribeTypeToBitMap)

export const SubscribeSchema = z.object({
  email: z.email(),
  types: z.array(z.enum(subscribeTypeKeys as [string, ...string[]])),
})

export type SubscribeDto = z.infer<typeof SubscribeSchema>

export const CancelSubscribeSchema = z.object({
  email: z.email(),
  cancelToken: z.string(),
})

export type CancelSubscribeDto = z.infer<typeof CancelSubscribeSchema>

export const BatchUnsubscribeSchema = z
  .object({
    emails: z.array(z.email()).optional(),
    all: z.boolean().optional(),
    search: z.string().trim().min(1).optional(),
  })
  .refine(
    (data) => data.all === true || (data.emails && data.emails.length > 0),
    {
      error: 'Either provide an emails array or set all to true',
    },
  )

export type BatchUnsubscribeDto = z.infer<typeof BatchUnsubscribeSchema>

export const SubscribeListQuerySchema = BasicPagerSchema.extend({
  search: z.string().trim().min(1).optional(),
})

export type SubscribeListQueryDto = z.infer<typeof SubscribeListQuerySchema>
