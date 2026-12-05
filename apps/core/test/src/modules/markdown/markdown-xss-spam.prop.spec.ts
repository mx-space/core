import fc from 'fast-check'
import { describe, expect, it } from 'vitest'

import { markdownToHtml } from '~/modules/markdown/markdown.util'

import {
  applyPatchBlocks,
  parsePatchBlocks,
} from '../../../../../../packages/cli/src/cli/draft/collab/patch'

describe('Markdown XSS/ReDoS & LiteXML CDATA patch invariants (Suite 7)', () => {
  it('neutralizes adversarial XSS payloads in markdownToHtml', () => {
    const arbXssPayload = fc.oneof(
      fc
        .stringMatching(/^[a-zA-Z0-9_()'" ]{1,30}$/)
        .map((body) => `<script>${body}</script>`),
      fc
        .stringMatching(/^[a-zA-Z0-9_() ]{1,20}$/)
        .map((body) => `<img src="x" onerror="${body}">`),
      fc
        .stringMatching(/^[a-zA-Z0-9_()]{1,20}$/)
        .map((body) => `[click](javascript:${body})`),
      fc
        .stringMatching(/^[a-zA-Z0-9 ]{1,20}$/)
        .map((body) => `||<script>${body}</script>||`),
    )

    fc.assert(
      fc.property(arbXssPayload, (md) => {
        const html = markdownToHtml(md)
        expect(html).not.toMatch(/<script\b/i)
        expect(html).not.toMatch(/\bonerror\s*=/i)
        expect(html).not.toMatch(/href\s*=\s*["']\s*javascript:/i)
      }),
      { numRuns: 150 },
    )
  })

  it('renders pathological repeated delimiters in bounded time (anti-ReDoS)', () => {
    fc.assert(
      fc.property(
        fc.constantFrom('|', '$', '*', '_', '['),
        fc.integer({ min: 50, max: 400 }),
        (ch, len) => {
          const input = ch.repeat(len)
          const start = performance.now()
          markdownToHtml(input)
          const elapsed = performance.now() - start
          expect(elapsed).toBeLessThan(100)
        },
      ),
      { numRuns: 40 },
    )
  })

  it('preserves arbitrary CDATA bodies byte-for-byte through parsePatchBlocks + applyPatchBlocks (7d63d5092)', () => {
    const arbCdataBody = fc
      .string({ minLength: 1, maxLength: 80 })
      .filter(
        (s) =>
          !s.includes(']]>') &&
          !s.includes('\r') &&
          !s.includes('<<<<<<< SEARCH') &&
          !s.includes('=======') &&
          !s.includes('>>>>>>> REPLACE'),
      )

    fc.assert(
      fc.property(arbCdataBody, (cdataBody) => {
        const originalXml =
          '<doc>\n  <p id="p1">Old paragraph</p>\n  <chart id="c1"><![CDATA[{"v":1}]]></chart>\n</doc>'
        const patchInput = [
          '<<<<<<< SEARCH',
          '  <chart id="c1"><![CDATA[{"v":1}]]></chart>',
          '=======',
          `  <chart id="c1"><![CDATA[${cdataBody}]]></chart>`,
          '>>>>>>> REPLACE',
        ].join('\n')

        const blocks = parsePatchBlocks(patchInput)
        const patched = applyPatchBlocks(originalXml, blocks)
        expect(patched).toContain(`<![CDATA[${cdataBody}]]>`)

        // CRLF normalization must parse identically to LF
        const crlfBlocks = parsePatchBlocks(patchInput.replaceAll('\n', '\r\n'))
        expect(crlfBlocks).toEqual(blocks)
      }),
      { numRuns: 150 },
    )
  })
})
