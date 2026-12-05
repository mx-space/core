import type { LexicalEditor, SerializedEditorState } from 'lexical'
import { $createParagraphNode, $createTextNode, $getRoot } from 'lexical'
import { act, createElement } from 'react'
import type { Root } from 'react-dom/client'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { RichEditor } from '~/vendor/rich-editor/core/RichEditor'

import { createLoadedContentTracker, loadedContentKey } from './loaded-content'

const { whiteboardStub } = vi.hoisted(() => ({
  whiteboardStub: async () => {
    const { DecoratorNode } = await import('lexical')
    class WhiteboardStubNode extends DecoratorNode<null> {
      static getType() {
        return 'excalidraw'
      }
      static clone(node: WhiteboardStubNode) {
        return new WhiteboardStubNode(node.__key)
      }
      createDOM() {
        return document.createElement('div')
      }
      updateDOM() {
        return false
      }
      decorate() {
        return null
      }
    }
    return WhiteboardStubNode
  },
}))
vi.mock('@haklex/rich-ext-whiteboard', async () => ({
  WhiteboardEditNode: await whiteboardStub(),
  WhiteboardPlugin: () => null,
}))
vi.mock('@haklex/rich-ext-whiteboard/static', async () => ({
  WhiteboardNode: await whiteboardStub(),
}))

const text = (value: string) => ({
  detail: 0,
  format: 0,
  mode: 'normal',
  style: '',
  text: value,
  type: 'text',
  version: 1,
})

const storedDocument = {
  root: {
    children: [
      {
        children: [text('Hello')],
        direction: 'ltr',
        format: '',
        indent: 0,
        type: 'paragraph',
        version: 1,
      },
      {
        children: [text('World')],
        direction: 'ltr',
        format: '',
        indent: 0,
        type: 'heading',
        tag: 'h2',
        version: 1,
      },
    ],
    direction: 'ltr',
    format: '',
    indent: 0,
    type: 'root',
    version: 1,
  },
} as unknown as SerializedEditorState

let container: HTMLDivElement
let root: Root

beforeEach(() => {
  container = document.createElement('div')
  document.body.append(container)
  root = createRoot(container)
})

afterEach(() => {
  act(() => root.unmount())
  container.remove()
})

async function mountEditor(initialValue?: SerializedEditorState) {
  const tracker = createLoadedContentTracker()
  const emissions: Array<{ json: string; loaded: boolean }> = []
  let editor: LexicalEditor | null = null
  await act(async () => {
    root.render(
      createElement(RichEditor, {
        autoFocus: true,
        initialValue,
        onChange: (value: SerializedEditorState) => {
          emissions.push({
            json: JSON.stringify(value),
            loaded: tracker.matches(value),
          })
        },
        onEditorReady: (ready: LexicalEditor | null) => {
          editor = ready
          tracker.capture(ready)
        },
      }),
    )
  })
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 50))
  })
  return { editor: editor as LexicalEditor | null, emissions }
}

describe('loaded content tracker', () => {
  it('recognizes the re-serialized document the editor emits on load', async () => {
    const { emissions } = await mountEditor(storedDocument)

    expect(emissions.length).toBeGreaterThan(0)
    expect(
      emissions.every(({ json }) => json !== JSON.stringify(storedDocument)),
    ).toBe(true)
    expect(emissions.every(({ loaded }) => loaded)).toBe(true)
  })

  it('recognizes the empty document a new editor emits', async () => {
    const { emissions } = await mountEditor()

    expect(emissions.length).toBeGreaterThan(0)
    expect(emissions.every(({ loaded }) => loaded)).toBe(true)
  })

  it('reports a real edit, and every emission after it, as a change', async () => {
    const { editor, emissions } = await mountEditor(storedDocument)
    const loadEmissions = emissions.length

    await act(async () => {
      editor!.update(() => {
        $getRoot().append(
          $createParagraphNode().append($createTextNode('typed')),
        )
      })
      await new Promise((resolve) => setTimeout(resolve, 50))
    })
    await act(async () => {
      editor!.update(() => {
        $getRoot().getLastChild()?.remove()
      })
      await new Promise((resolve) => setTimeout(resolve, 50))
    })

    const afterEdit = emissions.slice(loadEmissions)
    expect(afterEdit.length).toBeGreaterThanOrEqual(2)
    expect(afterEdit.every(({ loaded }) => !loaded)).toBe(true)
  })
})

describe('loadedContentKey', () => {
  it('ignores block ids but keeps other node state', () => {
    const withIds = {
      root: {
        ...storedDocument.root,
        children: [
          {
            ...storedDocument.root.children[0],
            $: { blockId: 'a', tone: 'x' },
          },
        ],
      },
    } as unknown as SerializedEditorState
    const otherIds = {
      root: {
        ...storedDocument.root,
        children: [
          {
            ...storedDocument.root.children[0],
            $: { blockId: 'b', tone: 'x' },
          },
        ],
      },
    } as unknown as SerializedEditorState
    const otherState = {
      root: {
        ...storedDocument.root,
        children: [
          {
            ...storedDocument.root.children[0],
            $: { blockId: 'a', tone: 'y' },
          },
        ],
      },
    } as unknown as SerializedEditorState

    expect(loadedContentKey(withIds)).toBe(loadedContentKey(otherIds))
    expect(loadedContentKey(withIds)).not.toBe(loadedContentKey(otherState))
  })
})
