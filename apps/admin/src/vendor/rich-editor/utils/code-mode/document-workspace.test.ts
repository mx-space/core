// @vitest-environment node
import type { SerializedEditorState, SerializedLexicalNode } from 'lexical'
import { describe, expect, it, vi } from 'vitest'

import {
  createDocumentWorkspace,
  type CreateDocumentWorkspaceOptions,
} from './document-workspace'
import { createReplTools } from './repl-tools'
import { createQuickJsRunner } from './sandbox/quickjs-runner'

function para(id: string, text: string, format = 0): SerializedLexicalNode {
  return {
    type: 'paragraph',
    version: 1,
    direction: null,
    format: '',
    indent: 0,
    textFormat: 0,
    textStyle: '',
    children: [
      {
        type: 'text',
        text,
        version: 1,
        detail: 0,
        format,
        mode: 'normal',
        style: format ? 'color: red' : '',
      },
    ],
    $: { blockId: id },
  } as SerializedLexicalNode
}

function state(children: SerializedLexicalNode[]): SerializedEditorState {
  return {
    root: {
      type: 'root',
      version: 1,
      children,
      direction: null,
      format: '',
      indent: 0,
    },
  } as SerializedEditorState
}

const ids = (doc: SerializedEditorState) =>
  doc.root.children.map(
    (node) => (node as { $?: { blockId?: string } }).$?.blockId,
  )

function setup(
  overrides: Partial<CreateDocumentWorkspaceOptions> = {},
  doc = state([
    para('a', 'Hello world'),
    para('b', 'Second', 1),
    para('c', 'Third'),
  ]),
) {
  let current = doc
  const applyDocument = vi.fn((target: SerializedEditorState) => {
    current = target
  })
  const workspace = createDocumentWorkspace({
    getEditorState: () => current,
    applyDocument,
    ownsWrites: () => true,
    ...overrides,
  })
  const tools = createReplTools({
    functions: workspace.functions,
    host: createQuickJsRunner(),
    description: 'x',
    finish: workspace.finish,
  })
  workspace.beginRun()
  tools.beginRun()
  const run = async (code: string) => {
    const result = await tools.repl.execute({ code })
    if (!result.ok) throw new Error(result.error.message)
    return result
  }
  return { workspace, run, applyDocument, current: () => current }
}

describe('doc functions, review findings', () => {
  it('puts a new block before a replaced one, keeping the replaced block its id', async () => {
    const { run, current } = setup()
    const result = await run(
      'await doc.replace("a", \'<p>new</p><p id="a">old</p>\')',
    )
    expect(result.content).not.toMatch(/failed|not applied/)
    const list = ids(current())
    expect(new Set(list).size).toBe(list.length)
    expect(list.slice(1)).toEqual(['a', 'b', 'c'])
  })

  it('refuses two new blocks that share an id', async () => {
    const { run } = setup()
    const result = await run(
      'await doc.insert("end", \'<p id="x">1</p><p id="x">2</p>\')',
    )
    expect(result.content).toMatch(/Block id x already exists/)
  })

  it('applies a removal and insertion of most blocks', async () => {
    const { run, current } = setup(
      {},
      state([
        para('a', 'one'),
        para('b', 'two'),
        para('c', 'three'),
        para('d', 'four'),
      ]),
    )
    const result = await run(
      'for (const id of ["b", "c", "d"]) await doc.remove(id); await doc.insert("end", "<p>2</p><p>3</p><p>4</p>")',
    )
    expect(result.content).not.toMatch(/not applied/)
    expect(current().root.children).toHaveLength(4)
    expect(ids(current())[0]).toBe('a')
  })

  it('rolls the working copy back when its edits could not be applied', async () => {
    let fail = true
    const ctx = setup()
    const applyDocument = ctx.applyDocument.getMockImplementation()!
    ctx.applyDocument.mockImplementation((target) => {
      if (fail) {
        fail = false
        throw new Error('upload failed')
      }
      applyDocument(target)
    })
    const first = await ctx.run('await doc.insert("end", "<p>added</p>")')
    expect(first.content).toMatch(/not applied: upload failed/)
    const outline = await ctx.run('return await doc.outline()')
    expect(outline.content).not.toContain('added')
    await ctx.run('await doc.insert("end", "<p>added</p>")')
    expect(ctx.current().root.children).toHaveLength(4)
  })

  it('runs a pattern search inside the sandbox, under its time limit', async () => {
    const workspace = createDocumentWorkspace({
      getEditorState: () => state([para('a', `${'a'.repeat(30)}!`)]),
      ownsWrites: () => false,
    })
    const tools = createReplTools({
      functions: workspace.functions,
      host: createQuickJsRunner(),
      description: 'x',
      finish: workspace.finish,
      limits: { cpuMs: 300, hostCalls: 50, memoryBytes: 32 * 1024 * 1024 },
    })
    workspace.beginRun()
    tools.beginRun()
    const started = performance.now()
    const result = await tools.repl.execute({
      code: 'return await doc.find("(a+)+$", true)',
    })
    expect(performance.now() - started).toBeLessThan(3000)
    expect(result.ok && result.content).toMatch(/^Script (failed|timed out)/)
  }, 30_000)

  it('finds a pattern and shows the text around the whole match', async () => {
    const body = `${'x'.repeat(100)}START${'m'.repeat(100)}END${'z'.repeat(100)}`
    const { run } = setup({}, state([para('a', body)]))
    const result = await run('return await doc.find("START.*END", true)')
    const [hit] = JSON.parse(result.content.split('Result: ')[1]) as Array<{
      id: string
      text: string
    }>
    expect(hit.id).toBe('a')
    expect(hit.text).toBe(body.slice(40, 105 + 103 + 60))
  })
})

describe('doc functions called without await', () => {
  it('runs them in the order the script called them, so none is lost', async () => {
    const { run, current } = setup()
    const result = await run(
      'doc.edit("a", "Hello", "Hi"); doc.edit("c", "Third", "3rd"); return await doc.read(["a", "c"])',
    )
    expect(result.content).toContain('Hi world')
    expect(result.content).toContain('3rd')
    expect(ids(current())).toEqual(['a', 'b', 'c'])
    expect(JSON.stringify(current())).toContain('Hi world')
    expect(JSON.stringify(current())).toContain('3rd')
  })

  it('applies a last edit the script did not wait for', async () => {
    const { run, current } = setup()
    await run('doc.edit("a", "Hello", "Hi")')
    expect(JSON.stringify(current())).toContain('Hi world')
  })
})

describe('doc functions', () => {
  it('reads the outline, blocks and the whole article as LiteXML', async () => {
    const { run } = setup()
    const result = await run(
      'return [await doc.outline(), await doc.read(["a"]), (await doc.read()).length > 0]',
    )
    expect(result.content).toContain('a paragraph Hello world')
    expect(result.content).toContain('<p id=\\"a\\">Hello world</p>')
    expect(result.content).toContain('true]')
  })

  it('finds blocks by text and by pattern', async () => {
    const { run } = setup()
    const result = await run(
      'return [await doc.find("second"), await doc.find("^T", true)]',
    )
    expect(result.content).toContain(
      '[{"id":"b","text":"Second"}],[{"id":"c","text":"Third"}]',
    )
  })

  it('edits one exact piece of a block and applies only that block', async () => {
    const { run, applyDocument, current } = setup()
    const result = await run('await doc.edit("a", "world", "earth")')
    expect(result.content).toContain('Document: replaced a.')
    expect(applyDocument).toHaveBeenCalledTimes(1)
    const [a, b] = current().root.children as unknown as {
      children: { text: string; style: string }[]
    }[]
    expect(a.children[0].text).toBe('Hello earth')
    // An untouched block keeps the editor's own JSON, inline style included.
    expect(b.children[0].style).toBe('color: red')
  })

  it('refuses an edit whose text is missing or not unique', async () => {
    const { run } = setup({}, state([para('a', 'one one')]))
    expect((await run('await doc.edit("a", "two", "x")')).content).toMatch(
      /old was not found in block a/,
    )
    expect((await run('await doc.edit("a", "one", "x")')).content).toMatch(
      /appears 2 times/,
    )
  })

  it('replaces a block, keeping its id on the first new block', async () => {
    const { run, current } = setup()
    const result = await run(
      'return await doc.replace("b", "<h2>Title</h2><p>More</p>")',
    )
    expect(ids(current())[1]).toBe('b')
    expect(ids(current())).toHaveLength(4)
    expect(result.content).toMatch(/Result: \["b","\w{21}"\]/)
  })

  it('inserts blocks with fresh ids where asked', async () => {
    const { run, current } = setup()
    const result = await run(
      'const [x] = await doc.insert({ after: "a" }, "<p>Inserted</p>"); await doc.insert("start", "<p>First</p>"); return x',
    )
    const order = ids(current())
    expect(order).toHaveLength(5)
    expect([order[1], order[3], order[4]]).toEqual(['a', 'b', 'c'])
    expect(result.content).toContain(`Result: "${order[2]}"`)
    expect(order[0]).toMatch(/^\w{21}$/)
  })

  it("refuses a new block that reuses another block's id", async () => {
    const { run } = setup()
    expect(
      (await run('await doc.insert("end", \'<p id="a">dup</p>\')')).content,
    ).toMatch(/Block id a already exists/)
  })

  it('removes a block', async () => {
    const { run, current } = setup()
    await run('await doc.remove("c")')
    expect(ids(current())).toEqual(['a', 'b'])
  })

  it('keeps edits made before a script fails, and says which they are', async () => {
    const { run, current } = setup()
    const result = await run(
      'await doc.edit("a", "world", "there"); throw new Error("later")',
    )
    expect(result.content).toContain('Script failed\nError: Error: later')
    expect(result.content).toContain('Document: replaced a.')
    expect(
      (current().root.children[0] as never as { children: { text: string }[] })
        .children[0].text,
    ).toBe('Hello there')
  })

  it('returns proposals as operations when the run does not own its writes', async () => {
    const { run, applyDocument } = setup({
      applyDocument: undefined,
      ownsWrites: () => false,
    })
    const result = await run('await doc.remove("b")')
    expect(applyDocument).not.toHaveBeenCalled()
    expect(result.operationsMode).toBe('replace')
    expect(result.operations).toEqual([
      expect.objectContaining({ op: 'delete', blockId: 'b' }),
    ])
  })

  it('leaves the document alone when a script only reads', async () => {
    const { run, applyDocument } = setup()
    const result = await run('return (await doc.outline()).split("\\n").length')
    expect(result.content).toBe('Script completed\nResult: 3')
    expect(applyDocument).not.toHaveBeenCalled()
  })

  it('hands back the selection and the review', async () => {
    const { run } = setup({
      getSelectionXml: () => '<p id="b">Second</p>',
      getReviewXml: () => '',
    })
    expect(
      (await run('return [await doc.selection(), await doc.review()]')).content,
    ).toContain('["<p id=\\"b\\">Second</p>",""]')
  })

  it('reports the document it read and changed as touched files', async () => {
    const { run, workspace } = setup({ getSelectionXml: () => '' })
    await run('await doc.edit("a", "world", "earth")')
    const touched = workspace.touchedFiles()
    expect(touched.map((file) => file.path)).toEqual([
      '/doc.xml',
      '/review.xml',
    ])
    expect(touched[0].content).toContain('Hello earth')
  })
})
