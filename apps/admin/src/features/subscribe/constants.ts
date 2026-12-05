import type { TranslationKey } from '~/i18n/types'
import { adminQueryKeys } from '~/query/keys'

import {
  SubscribeNoteCreateBit,
  SubscribePostCreateBit,
  SubscribeRecentCreateBit,
  SubscribeSayCreateBit,
} from '~/api/subscribe'

export const pageSize = 50
export const subscribeQueryKey = adminQueryKeys.subscribe.root

export const subscribeBits: Array<{
  bit: number
  className: string
  labelKey: TranslationKey
}> = [
  {
    bit: SubscribePostCreateBit,
    className: 'bg-info-soft text-info',
    labelKey: 'subscribe.bit.post',
  },
  {
    bit: SubscribeNoteCreateBit,
    className: 'bg-success-soft text-success',
    labelKey: 'subscribe.bit.note',
  },
  {
    bit: SubscribeRecentCreateBit,
    className: 'bg-warning-soft text-warning',
    labelKey: 'subscribe.bit.recent',
  },
  {
    bit: SubscribeSayCreateBit,
    className: 'bg-accent-soft text-accent',
    labelKey: 'subscribe.bit.say',
  },
]
