import type { BetterAuthOptions } from 'better-auth'
import type { Redis } from 'ioredis'

import { RedisKeys } from '~/constants/cache.constant'
import { getRedisKey } from '~/utils/redis.util'

type RateLimitStorage = NonNullable<
  NonNullable<BetterAuthOptions['rateLimit']>['customStorage']
>

const CONSUME_SCRIPT = `
local count = redis.call('INCR', KEYS[1])
if count == 1 then
  redis.call('EXPIRE', KEYS[1], ARGV[1])
end
return {count, redis.call('TTL', KEYS[1])}
`

export const AUTH_RATE_LIMIT_RULES = {
  '/sign-in/*': { window: 60, max: 5 },
}

export function createRedisRateLimitStorage(
  getClient: () => Redis,
): RateLimitStorage {
  return {
    async consume(key, rule) {
      const [count, ttl] = (await getClient().eval(
        CONSUME_SCRIPT,
        1,
        getRedisKey(RedisKeys.AuthRateLimit, key),
        String(rule.window),
      )) as [number, number]
      if (count <= rule.max) return { allowed: true, retryAfter: null }
      return { allowed: false, retryAfter: ttl > 0 ? ttl : rule.window }
    },
  }
}
