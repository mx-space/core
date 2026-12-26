// @vitest-environment node
import type { SerializedEditorState, SerializedLexicalNode } from 'lexical'
import { describe, expect, it, vi } from 'vitest'

import { createEmbedMount } from '../document-code/embed-mount'
import { createDocumentWorkspace } from './document-workspace'
import { createEmbedFunctions } from './embed-functions'
import { createReplTools } from './repl-tools'
import { createQuickJsRunner } from './sandbox/quickjs-runner'

const OWN = 'https://cdn.example.test'
const SCENE_URL = `${OWN}/2026/1226/arch.excalidraw`
const IMAGE_URL = `${OWN}/2026/1226/photo.png`
const scene = {
  type: 'excalidraw',
  elements: [
    {
      id: 't1',
      type: 'text',
      text: '架构',
      originalText: '架构',
      fontSize: 20,
      width: 40,
      height: 25,
    },
  ],
  appState: {},
  files: {},
}

const node = (fields: Record<string, unknown>) =>
  ({ version: 1, ...fields }) as unknown as SerializedLexicalNode
const doc = (children: SerializedLexicalNode[]) =>
  ({
    root: {
      type: 'root',
      version: 1,
      children,
      direction: null,
      format: '',
      indent: 0,
    },
  }) as SerializedEditorState

function setup() {
  const uploads: { path: string; content: string }[] = []
  const remote = new Map([[SCENE_URL, JSON.stringify(scene)]])
  const embeds = createEmbedMount({
    isOwnUrl: (url) => url.startsWith(OWN),
    fetchText: async (url) => {
      const text = remote.get(url)
      if (text === undefined) throw new Error('404')
      return text
    },
    applyDelta: vi.fn(async (base: any, delta: any) => ({ ...base, ...delta })),
    upload: async (file) => {
      uploads.push(file)
      return `${OWN}/versions/v${uploads.length}`
    },
    canUpload: () => true,
    getCurrentRef: () => null,
    createAssetKey: () => 'key',
  })
  let current = doc([
    node({ type: 'excalidraw', snapshot: SCENE_URL, $: { blockId: 'x' } }),
    node({
      type: 'image',
      src: IMAGE_URL,
      altText: 'photo',
      $: { blockId: 'i' },
    }),
  ])
  const applyDocument = vi.fn((target: SerializedEditorState) => {
    current = target
  })
  const workspace = createDocumentWorkspace({
    getEditorState: () => current,
    applyDocument,
    ownsWrites: () => true,
    embeds,
  })
  const tools = createReplTools({
    functions: [
      ...workspace.functions,
      ...createEmbedFunctions({ session: workspace.ensureSession, embeds }),
    ],
    host: createQuickJsRunner(),
    description: 'x',
    finish: workspace.finish,
  })
  workspace.beginRun()
  tools.beginRun()
  const run = async (code: string) => {
    const result = await tools.repl.execute({ code })
    if (!result.ok) throw new Error(result.error.message)
    return result as typeof result & { images?: { url: string }[] }
  }
  return { run, uploads, current: () => current, applyDocument }
}

describe('embed functions', () => {
  it('lists embeds and reads a drawing as JSON', async () => {
    const { run } = setup()
    const result = await run(
      'const paths = await embeds.list(); return [paths, JSON.parse(await embeds.read(paths.find((p) => p.endsWith(".excalidraw")))).elements[0].text]',
    )
    expect(result.content).toContain('/embeds/x.excalidraw')
    expect(result.content).toContain('"架构"')
  })

  it('saves an edited drawing as a new version the block points at', async () => {
    const { run, uploads, current } = setup()
    await run(
      'await embeds.edit("x.excalidraw", \'"text": "架构"\', \'"text": "整体架构"\')',
    )
    expect(uploads).toHaveLength(1)
    expect(JSON.parse(uploads[0].content).elements[0].text).toBe('整体架构')
    expect(
      (current().root.children[0] as unknown as { snapshot: string }).snapshot,
    ).toBe(`${OWN}/versions/v1`)
  })

  it('refuses to write an image and says how to copy it', async () => {
    const { run } = setup()
    const result = await run('await embeds.write("/embeds/i.png", "x")')
    expect(result.content).toMatch(/read-only\. Copy it/)
  })

  it('shows an image with the result', async () => {
    const { run } = setup()
    const result = await run(
      'await embeds.view("/embeds/i.png"); return "seen"',
    )
    expect(result.images).toEqual([expect.objectContaining({ url: IMAGE_URL })])
  })

  it('refuses to view a file that is not an image', async () => {
    const { run } = setup()
    expect((await run('await embeds.view("x.excalidraw")')).content).toMatch(
      /is not an image/,
    )
  })

  it('copies a drawing to a new name for a new block', async () => {
    const { run, uploads, current } = setup()
    await run(
      'await embeds.copy("x.excalidraw", "copy.excalidraw"); await doc.insert("end", "<excalidraw>/embeds/copy.excalidraw</excalidraw>")',
    )
    expect(uploads).toHaveLength(1)
    expect(current().root.children).toHaveLength(3)
  })
})
