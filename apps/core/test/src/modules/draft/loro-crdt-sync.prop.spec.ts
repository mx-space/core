import {
  createContentDoc,
  editDocFields,
  readDocContent,
} from '@mx-space/editor/loro'
import fc from 'fast-check'
import { LoroDoc } from 'loro-crdt'
import { describe, expect, it } from 'vitest'

const paragraph = (text: string, blockId?: string) => ({
  type: 'paragraph',
  direction: null,
  format: '',
  indent: 0,
  textFormat: 0,
  textStyle: '',
  version: 1,
  children: [
    {
      detail: 0,
      format: 0,
      mode: 'normal',
      style: '',
      text,
      type: 'text',
      version: 1,
    },
  ],
  ...(blockId ? { $: { blockId } } : {}),
})

const makeState = (children: object[]) =>
  JSON.stringify({
    root: {
      children,
      direction: null,
      format: '',
      indent: 0,
      type: 'root',
      version: 1,
    },
  })

describe('Loro CRDT <-> Lexical sync invariants (Suite 11)', () => {
  it('mints unique non-empty blockIds for every imported block (4ccae74f9)', () => {
    const arbTexts = fc.array(fc.stringMatching(/^[A-Za-z0-9 ]{1,24}$/), {
      minLength: 1,
      maxLength: 8,
    })

    fc.assert(
      fc.property(arbTexts, (texts) => {
        const doc = createContentDoc(
          {
            title: 'Initial',
            content: makeState(texts.map((t) => paragraph(t))),
          },
          'init',
        )
        const exported = JSON.parse(readDocContent(doc).content) as {
          root: { children: Array<{ $?: { blockId?: string } }> }
        }
        expect(exported.root.children).toHaveLength(texts.length)
        const ids = exported.root.children.map((c) => c.$?.blockId)
        for (const id of ids) {
          expect(typeof id).toBe('string')
          expect(id!.length).toBeGreaterThan(0)
        }
        expect(new Set(ids).size).toBe(ids.length)
      }),
      { numRuns: 40 },
    )
  })

  it('preserves unknown decorator nodes verbatim without spurious children arrays (b7170dead)', () => {
    const arbCustomNode = fc.record({
      type: fc.constantFrom('custom-map', 'custom-stock'),
      lat: fc.integer({ min: -90, max: 90 }),
      label: fc.stringMatching(/^[A-Za-z0-9_-]{1,16}$/),
      version: fc.constant(1),
    })

    fc.assert(
      fc.property(arbCustomNode, (customNode) => {
        const doc = createContentDoc(
          {
            title: 'With Custom Node',
            content: makeState([paragraph('Hello'), customNode]),
          },
          'init',
        )
        const exported = JSON.parse(readDocContent(doc).content) as {
          root: { children: Array<Record<string, unknown>> }
        }
        const rebuilt = exported.root.children[1]
        expect(rebuilt.type).toBe(customNode.type)
        expect(rebuilt.lat).toBe(customNode.lat)
        expect(rebuilt.label).toBe(customNode.label)
        expect('children' in rebuilt).toBe(false)
      }),
      { numRuns: 40 },
    )
  })

  it('converges across two peers applying concurrent field updates in arbitrary order', () => {
    const arbTag = fc.stringMatching(/^[a-z0-9]{2,12}$/)
    const arbNote = fc.stringMatching(/^[A-Za-z0-9 ]{1,24}$/)

    fc.assert(
      fc.property(arbTag, arbTag, arbNote, arbNote, (k1, k2, v1, v2) => {
        const base = createContentDoc(
          {
            title: 'Base',
            content: makeState([paragraph('Body')]),
            fields: { meta: { init: 'ok' }, typeSpecificData: null },
          },
          'init',
        )
        const snapshot = base.export({ mode: 'snapshot' })
        const frontiers = base.frontiers()

        const uA = editDocFields(
          base,
          frontiers,
          { meta: { [k1]: v1 } },
          'peer-a',
          { peer: 1n },
        )
        const uB = editDocFields(
          base,
          frontiers,
          { meta: { [k2]: v2 } },
          'peer-b',
          { peer: 2n },
        )

        const peerA = new LoroDoc()
        peerA.import(snapshot)
        peerA.import(uA)
        peerA.import(uB)

        const peerB = new LoroDoc()
        peerB.import(snapshot)
        peerB.import(uB)
        peerB.import(uA)

        expect(readDocContent(peerA)).toEqual(readDocContent(peerB))
      }),
      { numRuns: 40 },
    )
  })
})
