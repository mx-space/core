import fc from 'fast-check'
import { describe, expect, it } from 'vitest'

import { camelKey, transformRequestCase } from '~/common/pipes/case-transform'
import {
  snakeKey,
  transformResponseCase,
} from '~/common/response/case-transform'

const arbCanonicalCamelKey = fc
  .tuple(
    fc.stringMatching(/^[a-z]{1,8}$/),
    fc.array(fc.stringMatching(/^[A-Z][a-z]{1,6}$/), {
      minLength: 0,
      maxLength: 4,
    }),
  )
  .map(([head, parts]) => head + parts.join(''))

const arbSafePropKey = fc
  .stringMatching(/^[a-zA-Z0-9_-]{1,16}$/)
  .filter((k) => k !== '__proto__' && k !== 'constructor' && k !== 'prototype')

const arbJsonValue: fc.Arbitrary<unknown> = fc.letrec((tie) => ({
  value: fc.oneof(
    { depthSize: 'small' },
    fc.constant(null),
    fc.boolean(),
    fc.integer(),
    fc.string(),
    fc.date({ noInvalidDate: true }),
    fc.array(tie('value'), { maxLength: 4 }),
    fc.dictionary(arbSafePropKey, tie('value'), { maxKeys: 5 }),
  ),
})).value

describe('case-transform property invariants', () => {
  it('round-trips canonical camelCase keys via snakeKey -> camelKey', () => {
    fc.assert(
      fc.property(arbCanonicalCamelKey, (key) => {
        expect(camelKey(snakeKey(key))).toBe(key)
      }),
      { numRuns: 300 },
    )
  })

  it('is idempotent on arbitrary response objects (transform(transform(x)) == transform(x))', () => {
    fc.assert(
      fc.property(arbJsonValue, (value) => {
        const once = transformResponseCase(value)
        const twice = transformResponseCase(once)
        expect(twice).toEqual(once)
      }),
      { numRuns: 200 },
    )
  })

  it('preserves []-terminated bypass paths verbatim for every element', () => {
    fc.assert(
      fc.property(
        fc.array(
          fc.dictionary(
            arbSafePropKey,
            fc.oneof(fc.string(), fc.integer(), fc.boolean()),
            { minKeys: 1, maxKeys: 5 },
          ),
          { minLength: 1, maxLength: 5 },
        ),
        (items) => {
          const input = { bubbles: items, outerKey: { innerKey: 1 } }
          const out = transformResponseCase(input, ['bubbles[]']) as Record<
            string,
            unknown
          >
          expect(out.bubbles).toBe(items)
          expect(out.outer_key).toEqual({ inner_key: 1 })
        },
      ),
      { numRuns: 200 },
    )
  })

  it('preserves Buffer and Uint8Array instances verbatim', () => {
    fc.assert(
      fc.property(fc.uint8Array({ minLength: 0, maxLength: 64 }), (bytes) => {
        const buf = Buffer.from(bytes)
        const out = transformResponseCase({
          rawBuffer: buf,
          rawBytes: bytes,
        }) as Record<string, unknown>
        expect(out.raw_buffer).toBe(buf)
        expect(out.raw_bytes).toBe(bytes)
      }),
      { numRuns: 100 },
    )
  })

  it('preserves non-identifier keys (BCP-47 tags, URLs with underscores, UUIDs) and leading underscores across snakeKey and camelKey', () => {
    const arbNonIdentifierKey = fc.oneof(
      fc
        .tuple(fc.stringMatching(/^[a-z]{2}$/), fc.stringMatching(/^[A-Z]{2}$/))
        .map(([a, b]) => `${a}-${b}`),
      fc
        .stringMatching(/^[a-z0-9_-]{3,16}$/)
        .map((slug) => `https://example.com/${slug}`),
      fc.uuid(),
    )

    fc.assert(
      fc.property(arbNonIdentifierKey, (key) => {
        expect(snakeKey(key)).toBe(key)
        expect(camelKey(key)).toBe(key)
      }),
      { numRuns: 200 },
    )

    fc.assert(
      fc.property(
        fc.tuple(
          fc.stringMatching(/^_{1,3}$/),
          fc.stringMatching(/^[a-z][a-z_]{0,10}$/),
        ),
        ([prefix, body]) => {
          const key = prefix + body
          expect(snakeKey(key)).toBe(key)
          expect(camelKey(key).startsWith(prefix)).toBe(true)
        },
      ),
      { numRuns: 150 },
    )
  })

  it('shallow transformRequestCase only touches depth-0 keys and leaves nested objects untouched', () => {
    fc.assert(
      fc.property(
        fc.dictionary(arbSafePropKey, fc.string(), { minKeys: 1, maxKeys: 5 }),
        (nested) => {
          const input = { top_level_key: nested, another_key: 1 }
          const out = transformRequestCase(input, { deep: false }) as Record<
            string,
            unknown
          >
          expect(out.topLevelKey).toBe(nested)
          expect(out.anotherKey).toBe(1)
        },
      ),
      { numRuns: 150 },
    )
  })
})
