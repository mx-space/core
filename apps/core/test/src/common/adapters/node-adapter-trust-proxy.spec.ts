import { afterEach, describe, expect, it } from 'vitest'

import { resolveTrustProxy } from '~/common/adapters/node.adapter'

describe('resolveTrustProxy (INV-04)', () => {
  const original = process.env.TRUST_PROXY

  afterEach(() => {
    if (original === undefined) {
      delete process.env.TRUST_PROXY
    } else {
      process.env.TRUST_PROXY = original
    }
  })

  it('returns boolean true/false for TRUST_PROXY=true / false instead of invalid IP array', () => {
    process.env.TRUST_PROXY = 'true'
    expect(resolveTrustProxy()).toBe(true)

    process.env.TRUST_PROXY = 'TRUE'
    expect(resolveTrustProxy()).toBe(true)

    process.env.TRUST_PROXY = 'false'
    expect(resolveTrustProxy()).toBe(false)
  })

  it('returns hop predicate for numeric values and trimmed array for CIDR/IP lists', () => {
    process.env.TRUST_PROXY = '2'
    const fn = resolveTrustProxy() as (addr: string, hop: number) => boolean
    expect(typeof fn).toBe('function')
    expect(fn('127.0.0.1', 0)).toBe(true)
    expect(fn('127.0.0.1', 1)).toBe(true)
    expect(fn('127.0.0.1', 2)).toBe(false)

    process.env.TRUST_PROXY = '127.0.0.1, 10.0.0.0/8'
    expect(resolveTrustProxy()).toEqual(['127.0.0.1', '10.0.0.0/8'])
  })
})
