import fc from 'fast-check'
import { describe, expect, it } from 'vitest'

import { CollectionRefTypes } from '~/constants/db.constant'
import {
  isArticleVisibleToViewer,
  isGlobalArticleVisible,
} from '~/modules/ai/ai-article-visibility.util'
import {
  applyFreeWindowOnPublish,
  assertPaywallMetaValid,
  isInFreeWindow,
  readPaywallMeta,
} from '~/modules/post/post-paywall.util'

describe('Visibility & Paywall property invariants (Suite 4)', () => {
  const arbViewer = fc.record({
    isOwner: fc.option(fc.boolean(), { nil: undefined }),
    hasNotePassword: fc.option(fc.boolean(), { nil: undefined }),
  })

  const arbArticle = fc.oneof(
    fc.record({
      type: fc.constant(CollectionRefTypes.Post),
      document: fc.record({
        isPublished: fc.option(fc.boolean(), { nil: undefined }),
      }),
    }),
    fc.record({
      type: fc.constant(CollectionRefTypes.Note),
      document: fc.record({
        isPublished: fc.option(fc.boolean(), { nil: undefined }),
        password: fc.option(fc.constantFrom('', 'secret123'), {
          nil: undefined,
        }),
        hasPassword: fc.option(fc.boolean(), { nil: undefined }),
        publicAt: fc.option(
          fc.oneof(
            fc.constant(new Date(Date.now() - 86_400_000)),
            fc.constant(new Date(Date.now() + 86_400_000)),
          ),
          { nil: null },
        ),
      }),
    }),
    fc.record({
      type: fc.constant(CollectionRefTypes.Page),
      document: fc.constant({}),
    }),
    fc.record({
      type: fc.constant(CollectionRefTypes.Recently),
      document: fc.constant({}),
    }),
  )

  it('enforces privilege monotonicity: global visibility implies visibility for every viewer', () => {
    fc.assert(
      fc.property(arbArticle, arbViewer, (article, viewer) => {
        const globalVis = isGlobalArticleVisible(article)
        const viewerVis = isArticleVisibleToViewer(article, viewer)
        if (globalVis) {
          expect(viewerVis).toBe(true)
        }
        if (article.type === CollectionRefTypes.Recently) {
          expect(viewerVis).toBe(false)
        }
      }),
      { numRuns: 400 },
    )
  })

  it('never leaks unpublished, secret, or password-protected notes to anonymous viewers', () => {
    fc.assert(
      fc.property(arbArticle, (article) => {
        if (article.type === CollectionRefTypes.Note) {
          const doc = article.document as {
            isPublished?: boolean
            password?: string
            hasPassword?: boolean
            publicAt?: Date | null
          }
          const shouldHide =
            doc.isPublished === false ||
            Boolean(doc.password) ||
            Boolean(doc.hasPassword) ||
            (doc.publicAt != null && doc.publicAt.getTime() > Date.now())
          if (shouldHide) {
            expect(isGlobalArticleVisible(article)).toBe(false)
          }
        }
        if (article.type === CollectionRefTypes.Post) {
          const doc = article.document as { isPublished?: boolean }
          if (doc.isPublished === false) {
            expect(isGlobalArticleVisible(article)).toBe(false)
          }
        }
      }),
      { numRuns: 400 },
    )
  })

  it('applyFreeWindowOnPublish is idempotent and satisfies exact boundary algebra', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 1, max: 24 * 365 }),
        fc.integer({ min: 1_700_000_000_000, max: 1_900_000_000_000 }),
        fc.integer({ min: 1_700_000_000_000, max: 1_900_000_000_000 }),
        (hours, t1Ms, t2Ms) => {
          const t1 = new Date(t1Ms)
          const t2 = new Date(t2Ms)
          const meta = { paywall: { freeWindowHours: hours } }

          const once = applyFreeWindowOnPublish(meta, t1)
          const twice = applyFreeWindowOnPublish(once, t2)
          expect(twice).toEqual(once)

          expect(isInFreeWindow(once, t1)).toBe(true)
          expect(
            isInFreeWindow(once, new Date(t1Ms + hours * 3_600_000 - 1)),
          ).toBe(true)
          expect(isInFreeWindow(once, new Date(t1Ms + hours * 3_600_000))).toBe(
            false,
          )
        },
      ),
      { numRuns: 300 },
    )
  })

  it('readPaywallMeta never throws on arbitrary unknown inputs and assertPaywallMetaValid rejects invalid hours', () => {
    fc.assert(
      fc.property(fc.anything(), (raw) => {
        expect(() => readPaywallMeta(raw)).not.toThrow()
      }),
      { numRuns: 200 },
    )

    fc.assert(
      fc.property(
        fc.oneof(
          fc.integer({ max: -1 }),
          fc.integer({ min: 24 * 365 + 1, max: 100_000 }),
        ),
        (badHours) => {
          expect(() =>
            assertPaywallMetaValid({ paywall: { freeWindowHours: badHours } }),
          ).toThrow()
        },
      ),
      { numRuns: 100 },
    )
  })
})
