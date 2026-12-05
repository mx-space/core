import { createHmac } from 'node:crypto'

import fc from 'fast-check'
import { describe, expect, it } from 'vitest'

import { verifyWebhook, verifyWebhookSha1 } from '../src/handler'

describe('@mx-space/webhook signature property invariants', () => {
  it('never throws RangeError on arbitrary signatures of any byte length and accepts valid HMACs', () => {
    fc.assert(
      fc.property(
        fc.string({ minLength: 1, maxLength: 64 }),
        fc.string({ maxLength: 256 }),
        fc.string({ maxLength: 128 }),
        (secret, payload, randomSig) => {
          const validSha256 = createHmac('sha256', secret)
            .update(payload)
            .digest('hex')
          const validSha1 = createHmac('sha1', secret)
            .update(payload)
            .digest('hex')

          expect(verifyWebhook(secret, payload, validSha256)).toBe(true)
          expect(verifyWebhookSha1(secret, payload, validSha1)).toBe(true)

          // Arbitrary length/UTF-8 signature must return boolean cleanly, never throw
          expect(verifyWebhook(secret, payload, randomSig)).toBe(
            randomSig === validSha256,
          )
          expect(verifyWebhookSha1(secret, payload, randomSig)).toBe(
            randomSig === validSha1,
          )
        },
      ),
      { numRuns: 300 },
    )
  })
})
