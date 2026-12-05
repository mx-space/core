import {
  canonicalizeLanguageTag,
  matchLanguage,
  toScriptLevelTag,
} from '@mx-space/ai'
import fc from 'fast-check'
import { describe, expect, it } from 'vitest'

const KNOWN_TAGS = [
  'en',
  'en-US',
  'en-GB',
  'zh',
  'zh-CN',
  'zh-SG',
  'zh-Hans',
  'zh-TW',
  'zh-HK',
  'zh-Hant',
  'ja',
  'ja-JP',
  'ko',
  'ko-KR',
  'fr',
  'fr-FR',
  'de-DE',
  'es-ES',
  'pt-BR',
] as const

describe('BCP-47 language tag property invariants (Suite 6)', () => {
  it('canonicalizeLanguageTag is idempotent and case/separator/whitespace invariant', () => {
    fc.assert(
      fc.property(
        fc.constantFrom(...KNOWN_TAGS),
        fc.boolean(),
        fc.boolean(),
        fc.constantFrom('', ' ', '  \t'),
        (tag, upper, underscore, pad) => {
          const variant = `${pad}${(upper
            ? tag.toUpperCase()
            : tag.toLowerCase()
          ).replaceAll('-', underscore ? '_' : '-')}${pad}`

          const canon = canonicalizeLanguageTag(tag)
          const variantCanon = canonicalizeLanguageTag(variant)

          expect(canon).toBeDefined()
          expect(variantCanon).toBe(canon)
          expect(canonicalizeLanguageTag(canon)).toBe(canon)
        },
      ),
      { numRuns: 300 },
    )
  })

  it('never aliases Simplified Chinese (zh-Hans) with Traditional Chinese (zh-Hant)', () => {
    const hans = fc.constantFrom('zh', 'zh-CN', 'zh-SG', 'zh-Hans', 'zh_cn')
    const hant = fc.constantFrom('zh-TW', 'zh-HK', 'zh-MO', 'zh-Hant', 'zh_tw')

    fc.assert(
      fc.property(hans, hant, (sTag, tTag) => {
        expect(toScriptLevelTag(sTag)).not.toBe(toScriptLevelTag(tTag))
        expect(matchLanguage(sTag, [tTag])).toBeUndefined()
        expect(matchLanguage(tTag, [sTag])).toBeUndefined()
      }),
      { numRuns: 100 },
    )
  })

  it('exact canonical match always wins in matchLanguage regardless of candidate order', () => {
    fc.assert(
      fc.property(
        fc.constantFrom(...KNOWN_TAGS),
        fc.shuffledSubarray([...KNOWN_TAGS], { minLength: 1 }),
        (req, others) => {
          const expected = canonicalizeLanguageTag(req)!
          const candidates = [...others, req]
          // Test exact match at both head and tail of candidates
          expect(matchLanguage(req, candidates)).toBe(expected)
          expect(matchLanguage(req, [req, ...others])).toBe(expected)
        },
      ),
      { numRuns: 200 },
    )
  })

  it('never throws RangeError on arbitrary fuzzed strings', () => {
    fc.assert(
      fc.property(fc.string({ maxLength: 64 }), (raw) => {
        expect(() => canonicalizeLanguageTag(raw)).not.toThrow()
        expect(() => toScriptLevelTag(raw)).not.toThrow()
        expect(() => matchLanguage(raw, KNOWN_TAGS)).not.toThrow()
      }),
      { numRuns: 300 },
    )
  })
})
