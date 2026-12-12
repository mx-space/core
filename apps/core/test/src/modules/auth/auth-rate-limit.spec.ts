import { redisHelper } from 'test/helper/redis-mock.helper'
import { beforeEach, describe, expect, it } from 'vitest'

import { createRedisRateLimitStorage } from '~/modules/auth/auth-rate-limit'

describe('createRedisRateLimitStorage', () => {
  beforeEach(async () => {
    const helper = await redisHelper
    await helper.RedisService.getClient().flushall()
  })

  async function createStorage() {
    const helper = await redisHelper
    return createRedisRateLimitStorage(() => helper.RedisService.getClient())
  }

  it('allows max requests in a window and blocks the next one', async () => {
    const storage = await createStorage()
    const rule = { window: 60, max: 3 }

    for (let i = 0; i < 3; i++) {
      await expect(storage.consume('1.1.1.1|/sign-in/email', rule)).resolves.toEqual({
        allowed: true,
        retryAfter: null,
      })
    }
    const blocked = await storage.consume('1.1.1.1|/sign-in/email', rule)
    expect(blocked.allowed).toBe(false)
    expect(blocked.retryAfter).toBeGreaterThan(0)
    expect(blocked.retryAfter).toBeLessThanOrEqual(60)
  })

  it('counts each key separately', async () => {
    const storage = await createStorage()
    const rule = { window: 60, max: 1 }

    await storage.consume('1.1.1.1|/sign-in/email', rule)
    await expect(
      storage.consume('2.2.2.2|/sign-in/email', rule),
    ).resolves.toMatchObject({ allowed: true })
    await expect(
      storage.consume('1.1.1.1|/get-session', rule),
    ).resolves.toMatchObject({ allowed: true })
  })

  it('shares the count across storage instances backed by the same Redis', async () => {
    const first = await createStorage()
    const second = await createStorage()
    const rule = { window: 60, max: 1 }

    await first.consume('1.1.1.1|/sign-in/email', rule)
    await expect(
      second.consume('1.1.1.1|/sign-in/email', rule),
    ).resolves.toMatchObject({ allowed: false })
  })

  it('frees the key once the window passes', async () => {
    const storage = await createStorage()
    const rule = { window: 1, max: 1 }

    await storage.consume('1.1.1.1|/sign-in/email', rule)
    await new Promise((resolve) => setTimeout(resolve, 1100))
    await expect(
      storage.consume('1.1.1.1|/sign-in/email', rule),
    ).resolves.toMatchObject({ allowed: true })
  })
})
