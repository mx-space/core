import fc from 'fast-check'
import { describe, expect, it } from 'vitest'

import { SecretCodec } from '~/utils/secret-codec'

const arbHex64 = fc.stringMatching(/^[0-9a-f]{64}$/)
const arbPlainSecret = fc
  .string({ minLength: 1, maxLength: 128 })
  .filter((s) => !s.startsWith('$${mx}$$'))

describe('SecretCodec cryptographic property invariants', () => {
  it('round-trips arbitrary secrets and encrypt is idempotent', () => {
    fc.assert(
      fc.property(
        arbHex64,
        fc.string({ maxLength: 32 }),
        arbPlainSecret,
        (key, ctx, secret) => {
          const codec = new SecretCodec({ key })
          const enc1 = codec.encrypt(secret, ctx)
          expect(enc1).not.toBe(secret)
          expect(codec.decrypt(enc1, ctx)).toBe(secret)

          // Idempotence: encrypting an already-v2 ciphertext preserves it verbatim
          const enc2 = codec.encrypt(enc1, ctx)
          expect(enc2).toBe(enc1)
        },
      ),
      { numRuns: 150 },
    )
  })

  it('enforces AAD context binding and key isolation', () => {
    fc.assert(
      fc.property(
        arbHex64,
        arbHex64,
        fc.string({ maxLength: 24 }),
        fc.string({ maxLength: 24 }),
        arbPlainSecret,
        (key1, key2, ctx1, ctx2, secret) => {
          const codec1 = new SecretCodec({ key: key1 })
          const enc = codec1.encrypt(secret, ctx1)

          if (ctx1 !== ctx2) {
            expect(() => codec1.decrypt(enc, ctx2)).toThrow()
          }
          if (key1 !== key2) {
            const codec2 = new SecretCodec({ key: key2 })
            expect(() => codec2.decrypt(enc, ctx1)).toThrow()
          }
        },
      ),
      { numRuns: 100 },
    )
  })

  it('invalidates cached key material immediately when options.key rotates', () => {
    fc.assert(
      fc.property(arbHex64, arbHex64, arbPlainSecret, (key1, key2, secret) => {
        fc.pre(key1 !== key2)
        const opts = { key: key1 }
        const codec = new SecretCodec(opts)
        const enc1 = codec.encrypt(secret, 'cfg')
        expect(codec.decrypt(enc1, 'cfg')).toBe(secret)

        opts.key = key2
        expect(() => codec.decrypt(enc1, 'cfg')).toThrow()
        const enc2 = codec.encrypt(secret, 'cfg')
        expect(codec.decrypt(enc2, 'cfg')).toBe(secret)
      }),
      { numRuns: 60 },
    )
  })
})
