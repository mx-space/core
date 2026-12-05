import {
  ENTITY_ID_MAX_BIGINT,
  serializeEntityId,
  SNOWFLAKE_EPOCH_MS,
  SnowflakeGenerator,
  zEntityIdOrInt,
} from '@mx-space/db-schema'
import fc from 'fast-check'
import { describe, expect, it } from 'vitest'

describe('Snowflake & EntityId property invariants (Suite 8 + INV-09)', () => {
  it('generates strictly increasing unique positive IDs with bijective decode across bursts', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 0, max: 1023 }),
        fc.array(fc.constantFrom(0, 0, 0, 0, 1, 5, 50), {
          minLength: 2,
          maxLength: 80,
        }),
        (workerId, deltas) => {
          let currentMs = Number(SNOWFLAKE_EPOCH_MS)
          let idx = 0
          const gen = new SnowflakeGenerator({
            workerId,
            now: () => {
              const d = deltas[Math.min(idx, deltas.length - 1)]
              currentMs += d
              idx++
              return currentMs
            },
          })

          let prev = 0n
          for (let i = 0; i < deltas.length; i++) {
            const id = gen.nextId()
            const big = BigInt(id)
            expect(big > prev).toBe(true)
            expect(big <= ENTITY_ID_MAX_BIGINT).toBe(true)

            const decoded = gen.decode(id)
            expect(decoded.workerId).toBe(BigInt(workerId))
            expect(gen.decode(big)).toEqual(decoded)
            expect(serializeEntityId(big)).toBe(id)
            prev = big
          }
        },
      ),
      { numRuns: 200 },
    )
  })

  it('never generates 0n at epoch with workerId=0 (INV-09)', () => {
    const gen = new SnowflakeGenerator({
      workerId: 0,
      now: () => Number(SNOWFLAKE_EPOCH_MS),
    })
    const id = gen.nextId()
    expect(BigInt(id) > 0n).toBe(true)
  })

  it('produces strictly disjoint ID sets for distinct workers on identical clock traces', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 0, max: 1023 }),
        fc.integer({ min: 0, max: 1023 }),
        (w1, w2) => {
          fc.pre(w1 !== w2)
          const fixedNow = Number(SNOWFLAKE_EPOCH_MS) + 123_456
          const g1 = new SnowflakeGenerator({
            workerId: w1,
            now: () => fixedNow,
          })
          const g2 = new SnowflakeGenerator({
            workerId: w2,
            now: () => fixedNow,
          })

          const set1 = new Set(Array.from({ length: 16 }, () => g1.nextId()))
          for (let i = 0; i < 16; i++) {
            expect(set1.has(g2.nextId())).toBe(false)
          }
        },
      ),
      { numRuns: 150 },
    )
  })

  it('zEntityIdOrInt rejects booleans, unsafe integers > MAX_SAFE_INTEGER, and overflow strings (INV-09)', () => {
    expect(zEntityIdOrInt.safeParse(true).success).toBe(false)
    expect(zEntityIdOrInt.safeParse(false).success).toBe(false)
    expect(zEntityIdOrInt.safeParse('9223372036854775808').success).toBe(false)
    expect(zEntityIdOrInt.safeParse(Number.MAX_SAFE_INTEGER + 1).success).toBe(
      false,
    )

    fc.assert(
      fc.property(
        fc.bigInt({ min: 1n, max: ENTITY_ID_MAX_BIGINT }),
        (validBig) => {
          expect(zEntityIdOrInt.safeParse(validBig.toString()).success).toBe(
            true,
          )
        },
      ),
      { numRuns: 200 },
    )

    fc.assert(
      fc.property(
        fc.integer({ min: 1, max: Number.MAX_SAFE_INTEGER }),
        (safeInt) => {
          expect(zEntityIdOrInt.safeParse(safeInt).success).toBe(true)
        },
      ),
      { numRuns: 200 },
    )
  })
})
