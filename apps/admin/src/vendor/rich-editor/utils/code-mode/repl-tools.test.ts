// @vitest-environment node
import { describe, expect, it, vi } from 'vitest'

import type { CodeFunction } from './functions'
import { createReplTools } from './repl-tools'
import { createQuickJsRunner } from './sandbox/quickjs-runner'

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

const fn = (name: string, run: CodeFunction['run']): CodeFunction => ({
  name,
  signature: `${name}(): unknown`,
  run,
})

function setup(options: Partial<Parameters<typeof createReplTools>[0]> = {}) {
  const tools = createReplTools({
    functions: [
      fn('doc.read', (args) => `read ${JSON.stringify(args)}`),
      fn('slow', async () => {
        await sleep(120)
        return 'late'
      }),
      fn('view', (_args, context) => {
        context.addImage({ url: 'https://x.test/a.png', mimeType: 'image/png' })
        return 'shown'
      }),
      fn('boom', () => {
        throw new Error('no such block')
      }),
    ],
    host: createQuickJsRunner(),
    description: 'Run JavaScript.',
    waitMs: 60,
    pollMs: 300,
    ...options,
  })
  tools.beginRun()
  return tools
}

const exec = async (tools: ReturnType<typeof setup>, code: string) => {
  const result = await tools.repl.execute({ code })
  if (!result.ok) throw new Error(result.error.message)
  return result
}

describe('createReplTools, review findings', () => {
  it('delivers a finished script nobody polled with the next repl result, edits included', async () => {
    let edits = 0
    const tools = setup({
      finish: async () =>
        ++edits === 1
          ? {
              operations: [{ op: 'delete', blockId: 'a' } as never],
              operationsMode: 'replace' as const,
              note: 'Document: removed a.',
            }
          : {},
    })
    const first = await exec(tools, 'return await slow()')
    expect(first.content).toMatch(/Script running with id 1/)
    await sleep(200)
    const second = await exec(tools, 'return 2')
    expect(second.content).toContain('Script 1 finished')
    expect(second.content).toContain('"late"')
    expect(second.content).toContain('Document: removed a.')
    expect(second.operations).toEqual([{ op: 'delete', blockId: 'a' }])
  })
})

describe('createReplTools progress', () => {
  it('reports start, each function call, console lines and the end, tagged with the tool call', async () => {
    const events: Array<Record<string, unknown>> = []
    const tools = setup({
      currentCallId: () => 'call-7',
      onProgress: (event) => events.push(event),
    })
    await exec(
      tools,
      'console.log("hi"); await doc.read("a"); try { await boom() } catch {} return 1',
    )
    const kinds = events.map((event) => event.type)
    expect(kinds).toEqual([
      'start',
      'log',
      'call',
      'call-end',
      'call',
      'call-end',
      'end',
    ])
    expect(events[0]).toMatchObject({ script: '1', toolCallId: 'call-7' })
    expect(events[1]).toMatchObject({ script: '1', line: 'hi' })
    expect(events[2]).toMatchObject({
      name: 'doc.read',
      summary: 'a',
      index: 0,
    })
    expect(events[3]).toMatchObject({ index: 0, ok: true })
    expect(events[5]).toMatchObject({ index: 1, ok: false })
    expect(events[6]).toMatchObject({ script: '1', ok: true })
  })

  it('ends a failed script as not ok', async () => {
    const events: Array<Record<string, unknown>> = []
    const tools = setup({ onProgress: (event) => events.push(event) })
    await exec(tools, 'throw new Error("x")')
    expect(events.at(-1)).toMatchObject({ type: 'end', ok: false })
  })
})

describe('createReplTools', () => {
  it('runs a script and reports its result and logs', async () => {
    const result = await exec(
      setup(),
      'console.log("hi"); return await doc.read(["a"], 2)',
    )
    expect(result.content).toBe(
      'Script completed\nResult: "read [[\\"a\\"],2]"\nLogs:\nhi',
    )
  })

  it('says when nothing was returned', async () => {
    expect((await exec(setup(), 'await doc.read()')).content).toMatch(
      /Nothing was returned/,
    )
  })

  it('turns a failing function into an Error inside the script', async () => {
    const result = await exec(
      setup(),
      'try { await boom() } catch (e) { return e.message }',
    )
    expect(result.content).toContain('"no such block"')
  })

  it('reports an uncaught error with the logs so far', async () => {
    const result = await exec(setup(), 'console.log("before"); await boom()')
    expect(result.content).toBe(
      'Script failed\nError: Error: no such block\nLogs:\nbefore',
    )
  })

  it('forwards server functions', async () => {
    const forward = vi.fn(async (name: string, args: unknown[]) => ({
      name,
      args,
    }))
    const result = await exec(
      setup({ forward }),
      'return await server.search_articles({ keyword: "x" })',
    )
    expect(forward).toHaveBeenCalledWith('search_articles', [{ keyword: 'x' }])
    expect(result.content).toContain('"name":"search_articles"')
  })

  it('reports an unknown function', async () => {
    const result = await exec(setup(), 'return await nope()')
    expect(result.content).toMatch(/Script failed\nError: ReferenceError/)
  })

  it('answers running for a slow script and delivers it through poll', async () => {
    const tools = setup()
    const first = await exec(tools, 'return await slow()')
    expect(first.content).toBe('Script running with id 1. Call poll with id 1.')
    const busy = await exec(tools, 'return 1')
    expect(busy.content).toMatch(/Script 1 is still running/)
    const polled = await tools.poll.execute({ id: '1' })
    expect(polled.ok && polled.content).toBe('Script completed\nResult: "late"')
  })

  it('refuses to poll a script that does not exist', async () => {
    const result = await setup().poll.execute({ id: '9' })
    expect(result.ok && result.content).toMatch(/No script 9/)
  })

  it('attaches the document projection to the result that delivers the script', async () => {
    const finish = vi.fn(async () => ({
      note: 'Edited 1 block.',
      operations: [{ op: 'delete', blockId: 'a' }] as never,
      operationsMode: 'replace' as const,
    }))
    const tools = setup({ finish })
    const result = await exec(tools, 'await boom()')
    expect(finish).toHaveBeenCalledTimes(1)
    expect(result.content).toBe(
      'Script failed\nError: Error: no such block\nEdited 1 block.',
    )
    expect(result.operations).toEqual([{ op: 'delete', blockId: 'a' }])
    expect(result.operationsMode).toBe('replace')
  })

  it('attaches images the script showed, at most eight', async () => {
    const result = await exec(
      setup(),
      'for (let i = 0; i < 10; i++) await view(); return 1',
    )
    expect((result as { images?: unknown[] }).images).toHaveLength(8)
    expect(result.content).toMatch(/at most 8 images/)
  })

  it('cuts long output', async () => {
    const result = await exec(
      setup({ outputChars: 200 }),
      'return "x".repeat(1000)',
    )
    expect(result.content.length).toBeLessThan(260)
    expect(result.content).toMatch(/truncated 8\d\d characters/)
  })

  it('starts a fresh context for each agent run', async () => {
    const tools = setup()
    await exec(tools, 'globalThis.kept = 1')
    expect((await exec(tools, 'return typeof kept')).content).toContain(
      '"number"',
    )
    tools.beginRun()
    expect((await exec(tools, 'return typeof kept')).content).toContain(
      '"undefined"',
    )
  })

  it('rejects a call without code', async () => {
    const result = await setup().repl.execute({})
    expect(result.ok).toBe(false)
  })
})
