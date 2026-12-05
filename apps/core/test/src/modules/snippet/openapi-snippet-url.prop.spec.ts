import fc from 'fast-check'
import { describe, expect, it } from 'vitest'

import {
  normalizeSkillPath,
  SKILL_ROOT,
  toSkillBundleView,
} from '~/modules/snippet/snippet.views'
import { UrlBuilderService } from '~/processors/helper/helper.url-builder.service'

describe('Snippet skill path & UrlBuilder property invariants (Suite 12)', () => {
  it('normalizeSkillPath is idempotent and canonicalizes legacy roots under sk/ (4541ecac9)', () => {
    const arbSegment = fc.stringMatching(/^[a-z0-9_-]{1,12}$/)
    const arbSkillPath = fc
      .tuple(
        fc.constantFrom('sk', 'skill', 'skills', 'custom'),
        arbSegment,
        arbSegment,
      )
      .map(([root, dir, file]) => `${root}/${dir}/${file}`)

    fc.assert(
      fc.property(arbSkillPath, (rawPath) => {
        const normalized = normalizeSkillPath(rawPath)
        expect(normalized.startsWith(`${SKILL_ROOT}/`)).toBe(true)
        expect(normalizeSkillPath(normalized)).toBe(normalized)

        // Legacy skill/ and skills/ roots map identically to sk/
        const suffix = rawPath.split('/').slice(1).join('/')
        expect(normalizeSkillPath(`skill/${suffix}`)).toBe(
          `${SKILL_ROOT}/${suffix}`,
        )
        expect(normalizeSkillPath(`skills/${suffix}`)).toBe(
          `${SKILL_ROOT}/${suffix}`,
        )
      }),
      { numRuns: 200 },
    )
  })

  it('toSkillBundleView never produces double slashes in rawUrl regardless of serverUrl trailing slash', () => {
    const arbHost = fc.stringMatching(/^[a-z0-9]{3,10}\.[a-z]{2,4}$/)
    const arbSlug = fc.stringMatching(/^[a-z0-9-]{2,12}$/)

    fc.assert(
      fc.property(
        arbHost,
        fc.constantFrom('', '/'),
        arbSlug,
        (host, trailingSlash, slug) => {
          const serverUrl = `https://${host}${trailingSlash}`
          const row = {
            id: '1001',
            path: `sk/${slug}/SKILL.md`,
            comment: 'desc',
            raw: '# Skill',
            type: 'text',
          } as any
          const view = toSkillBundleView(row, [], serverUrl)
          expect(view.name).toBe(slug)
          expect(view.rawUrl).toBe(`https://${host}/s/sk/${slug}/SKILL.md`)
          expect(view.rawUrl.replace('https://', '')).not.toContain('//')
        },
      ),
      { numRuns: 150 },
    )
  })

  it('UrlBuilderService builds valid paths with no double slashes or undefined segments for slugged or unslugged notes (6731c88de)', () => {
    const builder = new UrlBuilderService({} as any)
    const arbSlug = fc.option(fc.stringMatching(/^[a-z0-9-]{1,16}$/), {
      nil: undefined,
    })

    fc.assert(
      fc.property(fc.integer({ min: 1, max: 99_999 }), arbSlug, (nid, slug) => {
        const path = builder.build({
          id: '1001',
          nid,
          slug: slug ?? null,
          title: 'Note',
        } as any)
        expect(path.startsWith('/')).toBe(true)
        expect(path).not.toContain('//')
        expect(path).not.toContain('undefined')
        expect(() => new URL(`https://example.com${path}`)).not.toThrow()
      }),
      { numRuns: 150 },
    )
  })
})
