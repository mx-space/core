// @vitest-environment node
import { describe, expect, it } from 'vitest'

import { codeArm } from './arms'
import {
  type EvalModel,
  type EvalStreamEvent,
  fixedTextChars,
  runTurn,
} from './harness'
import { runSuite } from './suite'
import { openTask, TASKS } from './tasks'

type Step = {
  text?: string
  call?: { name: string; arguments: Record<string, unknown> }
}

// A model that plays back fixed steps, one per request, with fixed usage.
function scripted(steps: Step[]): EvalModel & { requests: number } {
  const model = {
    name: 'scripted',
    requests: 0,
    async *stream(): AsyncIterable<EvalStreamEvent> {
      const step = steps[model.requests++] ?? { text: 'done' }
      yield {
        type: 'done',
        message: {
          role: 'assistant',
          content: [
            ...(step.text ? [{ type: 'text', text: step.text }] : []),
            ...(step.call
              ? [
                  {
                    type: 'toolCall',
                    id: `call-${model.requests}`,
                    ...step.call,
                  },
                ]
              : []),
          ],
          usage: { input: 100, output: 10, cacheRead: 50, cacheWrite: 5 },
        },
      }
    },
  }
  return model
}

const task = (id: string) => TASKS.find((item) => item.id === id)!

describe('eval tasks', () => {
  it.each(TASKS.map((item) => item.id))(
    '%s fails on an untouched document',
    (id) => {
      expect(task(id).judge(openTask(task(id))).pass).toBe(false)
    },
  )

  it('has ten tasks with distinct ids', () => {
    expect(new Set(TASKS.map((item) => item.id)).size).toBe(10)
  })
})

describe('runTurn', () => {
  it('runs tool calls through the arm and sums usage', async () => {
    const doc = openTask(task('typo'))
    const model = scripted([
      {
        call: {
          name: 'repl',
          arguments: {
            code: 'await doc.edit("a", "teh login", "the login"); await doc.edit("b", "recieve", "receive")',
          },
        },
      },
      { text: 'Fixed both typos.' },
    ])
    const turn = await runTurn({
      model,
      workspace: codeArm.create(doc),
      user: 'fix',
      sessionId: 's',
    })

    expect(turn.status).toBe('complete')
    expect(turn.reply).toBe('Fixed both typos.')
    expect(turn.calls).toHaveLength(1)
    expect(turn.calls[0].isError).toBe(false)
    expect(turn.usage).toEqual({
      calls: 2,
      input: 200,
      output: 20,
      cacheRead: 100,
      cacheWrite: 10,
    })
    expect(task('typo').judge(doc)).toMatchObject({ pass: true })
  })

  it('reports an unknown tool to the model as an error', async () => {
    const model = scripted([
      { call: { name: 'python', arguments: {} } },
      { text: 'ok' },
    ])
    const turn = await runTurn({
      model,
      workspace: codeArm.create(openTask(task('typo'))),
      user: 'x',
      sessionId: 's',
    })
    expect(turn.calls[0]).toMatchObject({ name: 'python', isError: true })
  })

  it('fails a turn that never stops calling tools', async () => {
    const steps = Array.from({ length: 50 }, () => ({
      call: { name: 'repl', arguments: { code: 'return 1' } },
    }))
    const turn = await runTurn({
      model: scripted(steps),
      workspace: codeArm.create(openTask(task('typo'))),
      user: 'x',
      sessionId: 's',
    })
    expect(turn.status).toBe('failed')
  })
})

describe('code arm', () => {
  it('edits through repl scripts and passes the judge', async () => {
    const doc = openTask(task('typo'))
    const model = scripted([
      {
        call: {
          name: 'repl',
          arguments: {
            code: 'await doc.edit("a", "teh login", "the login"); await doc.edit("b", "recieve", "receive"); return await doc.outline()',
          },
        },
      },
      { text: 'Fixed.' },
    ])
    const turn = await runTurn({
      model,
      workspace: codeArm.create(doc),
      user: 'fix',
      sessionId: 's',
    })
    expect(turn.calls[0].content).toMatch(/^Script completed/)
    expect(task('typo').judge(doc)).toMatchObject({ pass: true })
  })

  it('reaches server functions from a script', async () => {
    const doc = openTask(task('cite-article'))
    const model = scripted([
      {
        call: {
          name: 'repl',
          arguments: {
            code: 'const hits = await server.search_articles({ keyword: "Redis" }); await doc.insert("end", "<p>延伸阅读：《Redis 缓存实践》</p>"); return hits',
          },
        },
      },
      { text: 'Done.' },
    ])
    const workspace = codeArm.create(doc)
    expect(workspace.tools.map((tool) => tool.name)).toEqual(['repl', 'poll'])
    expect(workspace.tools[0].description).toContain('declare const server')
    const turn = await runTurn({
      model,
      workspace,
      user: 'cite',
      sessionId: 's',
    })
    expect(turn.calls[0].content).toContain('Redis 缓存实践')
    expect(task('cite-article').judge(doc)).toMatchObject({ pass: true })
  })
})

describe('runSuite', () => {
  it('judges each task and totals prompt tokens and cache share', async () => {
    const suite = await runSuite({
      arm: codeArm,
      model: scripted([]),
      tasks: [task('typo'), task('headings')],
    })
    expect(suite.totals).toMatchObject({
      passed: 0,
      tasks: 2,
      modelCalls: 2,
      promptTokens: 310,
      cacheRead: 100,
    })
    expect(suite.totals.cacheReadShare).toBeCloseTo(100 / 310)
    expect(suite.fixedText.total).toBe(
      fixedTextChars(codeArm.create(openTask(task('typo')))).total,
    )
  })
})
