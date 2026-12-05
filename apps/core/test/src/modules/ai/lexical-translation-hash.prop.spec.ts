import {
  BLOCK_ID_STATE_KEY,
  canReuseBlockTranslations,
  groupSegmentsByBlock,
  NODE_STATE_KEY,
  parseLexicalForTranslation,
  restoreLexicalTranslation,
} from '@mx-space/ai/translation'
import fc from 'fast-check'
import { describe, expect, it } from 'vitest'

import { ContentFormat } from '~/shared/types/content-format.type'
import {
  computeContentHash,
  contentIdentityChanged,
  extractFileUrlsFromContent,
} from '~/utils/content.util'

const arbWordText = fc
  .stringMatching(/^[A-Za-z0-9 ,.!?]{3,32}$/)
  .filter((s) => s.trim().length >= 3)

const arbBlockId = fc.stringMatching(/^blk_[a-z0-9]{6,10}$/)

const arbParagraphNode = fc
  .tuple(arbBlockId, arbWordText, fc.boolean())
  .map(([blockId, text, isInlineCode]) => ({
    type: 'paragraph',
    direction: 'ltr',
    format: '',
    indent: 0,
    version: 1,
    [NODE_STATE_KEY]: { [BLOCK_ID_STATE_KEY]: blockId },
    children: [
      {
        type: 'text',
        text,
        format: isInlineCode ? 16 : 0, // 16 = FORMAT_CODE
        detail: 0,
        mode: 'normal',
        style: '',
        version: 1,
      },
    ],
  }))

const arbHeadingNode = fc
  .tuple(arbBlockId, fc.constantFrom('h1', 'h2', 'h3'), arbWordText)
  .map(([blockId, tag, text]) => ({
    type: 'heading',
    tag,
    direction: 'ltr',
    format: '',
    indent: 0,
    version: 1,
    [NODE_STATE_KEY]: { [BLOCK_ID_STATE_KEY]: blockId },
    children: [
      {
        type: 'text',
        text,
        format: 0,
        detail: 0,
        mode: 'normal',
        style: '',
        version: 1,
      },
    ],
  }))

const arbCodeBlockNode = fc
  .tuple(arbBlockId, arbWordText)
  .map(([blockId, code]) => ({
    type: 'codeblock',
    code,
    language: 'ts',
    version: 1,
    [NODE_STATE_KEY]: { [BLOCK_ID_STATE_KEY]: blockId },
  }))

const arbLexicalState = fc
  .array(fc.oneof(arbParagraphNode, arbHeadingNode, arbCodeBlockNode), {
    minLength: 1,
    maxLength: 8,
  })
  .map((children) => ({
    root: {
      type: 'root',
      direction: 'ltr',
      format: '',
      indent: 0,
      version: 1,
      children,
    },
  }))

describe('Lexical translation, block reuse & content hash invariants (Suite 5)', () => {
  it('preserves tree structure, blockIds, and code blocks across parse -> apply', () => {
    fc.assert(
      fc.property(arbLexicalState, (state) => {
        const parsed = parseLexicalForTranslation(JSON.stringify(state))
        const translations = new Map<string, string>()
        for (const seg of parsed.segments) {
          if (seg.translatable) {
            translations.set(seg.id, `[TX] ${seg.text}`)
          }
        }
        const applied = JSON.parse(
          restoreLexicalTranslation(parsed, translations),
        )
        expect(applied.root.children).toHaveLength(state.root.children.length)

        for (let i = 0; i < state.root.children.length; i++) {
          const orig = state.root.children[i] as any
          const next = applied.root.children[i] as any
          expect(next.type).toBe(orig.type)
          expect(next[NODE_STATE_KEY]?.[BLOCK_ID_STATE_KEY]).toBe(
            orig[NODE_STATE_KEY]?.[BLOCK_ID_STATE_KEY],
          )
          if (orig.type === 'codeblock') {
            expect(next.code).toBe(orig.code)
          }
          if (orig.type === 'paragraph' && orig.children[0].format === 16) {
            expect(next.children[0].text).toBe(orig.children[0].text)
          }
        }
      }),
      { numRuns: 150 },
    )
  })

  it('never reuses a translated block that is byte-identical to source (b4c864085)', () => {
    fc.assert(
      fc.property(arbLexicalState, (state) => {
        const json = JSON.stringify(state)
        const parsed = parseLexicalForTranslation(json)
        const sourceBlocks = groupSegmentsByBlock(parsed)

        for (const [blockId, sourceBlock] of sourceBlocks) {
          if (
            sourceBlock.segments.length === 0 &&
            sourceBlock.propertySegments.length === 0
          ) {
            continue
          }
          // Byte-identical echo MUST NOT be reusable
          expect(canReuseBlockTranslations(sourceBlock, sourceBlock)).toBe(
            false,
          )

          // Genuinely translated copy MUST be reusable
          const translatedBlock = {
            segments: sourceBlock.segments.map((s) => ({
              ...s,
              text: `${s.text} (translated)`,
            })),
            propertySegments: sourceBlock.propertySegments.map((s) => ({
              ...s,
              text: `${s.text} (translated)`,
            })),
          }
          expect(canReuseBlockTranslations(sourceBlock, translatedBlock)).toBe(
            true,
          )
          expect(blockId.length).toBeGreaterThan(0)
        }
      }),
      { numRuns: 150 },
    )
  })

  it('treats blockId-only churn as zero content identity change (e61633f98)', () => {
    fc.assert(
      fc.property(
        arbLexicalState,
        fc.array(arbBlockId, { minLength: 8, maxLength: 8 }),
        (state, newIds) => {
          const mutated = structuredClone(state)
          mutated.root.children.forEach((child: any, idx: number) => {
            child[NODE_STATE_KEY][BLOCK_ID_STATE_KEY] = newIds[idx]
          })

          const docA = {
            title: 'Title',
            text: '',
            contentFormat: ContentFormat.Lexical,
            content: JSON.stringify(state),
          }
          const docB = {
            title: 'Title',
            text: '',
            contentFormat: ContentFormat.Lexical,
            content: JSON.stringify(mutated),
          }

          expect(computeContentHash(docA, 'zh-CN')).toBe(
            computeContentHash(docB, 'zh-CN'),
          )
          expect(contentIdentityChanged(docA, docB)).toBe(false)
        },
      ),
      { numRuns: 150 },
    )
  })

  it('extractFileUrlsFromContent is total and returns deduplicated http(s) URLs', () => {
    fc.assert(
      fc.property(fc.string({ maxLength: 200 }), (raw) => {
        const urls = extractFileUrlsFromContent({
          text: raw,
          content: raw,
          contentFormat: ContentFormat.Lexical,
          images: null,
          meta: raw,
        })
        expect(new Set(urls).size).toBe(urls.length)
        for (const u of urls) {
          expect(u).toMatch(/^https?:\/\//)
        }
      }),
      { numRuns: 150 },
    )
  })
})
