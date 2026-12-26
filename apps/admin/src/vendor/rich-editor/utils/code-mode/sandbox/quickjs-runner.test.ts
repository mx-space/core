// @vitest-environment node
import { describe, expect, it } from 'vitest'

import { buildPrelude, wrapBody } from './prelude'
import { createQuickJsRunner } from './quickjs-runner'
import { CODE_LIMITS, type CodeHostCall, type CodeLimits } from './types'

const prelude = buildPrelude({
  names: ['doc.read', 'echo', 'slow'],
  forward: ['server'],
})

const reply = (value: unknown) => JSON.stringify({ value })

const host: CodeHostCall = async (name, argsJSON) => {
  const args = JSON.parse(argsJSON) as unknown[]
  if (name === 'echo') return reply(args)
  if (name === 'doc.read') return reply(`read:${args[0]}`)
  if (name === 'slow') {
    await new Promise((resolve) => setTimeout(resolve, 150))
    return reply('late')
  }
  if (name.startsWith('server.')) return reply(`forwarded ${name}`)
  return JSON.stringify({ error: `${name} is not available.` })
}

async function run(
  code: string,
  options: {
    limits?: Partial<CodeLimits>
    call?: CodeHostCall
    session?: string
  } = {},
) {
  const runner = createQuickJsRunner()
  const outcome = await runner.run(
    {
      session: options.session ?? 's',
      setup: prelude,
      source: wrapBody(code),
      limits: { ...CODE_LIMITS, ...options.limits },
    },
    options.call ?? host,
  )
  runner.close(options.session ?? 's')
  return outcome
}

const parsed = (outcome: { output: string }) => JSON.parse(outcome.output)

describe('createQuickJsRunner live logs', () => {
  it('reports each console line while the script runs', async () => {
    const runner = createQuickJsRunner()
    const seen: string[] = []
    let atSlow: string[] = []
    const outcome = await runner.run(
      {
        session: 'live',
        setup: prelude,
        source: wrapBody(
          'console.log("start", 1); await slow(); console.log("end")',
        ),
        limits: CODE_LIMITS,
      },
      async (name, args) => {
        if (name === 'slow') atSlow = [...seen]
        return host(name, args)
      },
      undefined,
      (line) => seen.push(line),
    )
    runner.close('live')
    expect(outcome.status).toBe('ok')
    expect(atSlow).toEqual(['start 1'])
    expect(seen).toEqual(['start 1', 'end'])
  })
})

describe('createQuickJsRunner', () => {
  it('returns the value the script returns, with its logs', async () => {
    const outcome = await run('console.log("a", { b: 1 }); return 1 + 2')
    expect(outcome.status).toBe('ok')
    expect(parsed(outcome)).toEqual({ ok: true, value: 3, logs: ['a {"b":1}'] })
  })

  it('awaits host calls by dotted name with positional arguments', async () => {
    const outcome = await run(
      'const a = await doc.read("x"); const b = await echo(1, "two"); return [a, b]',
    )
    expect(parsed(outcome).value).toEqual(['read:x', [1, 'two']])
  })

  it('forwards any name under a forwarded namespace', async () => {
    const outcome = await run(
      'return await server.search_articles({ keyword: "redis" })',
    )
    expect(parsed(outcome).value).toBe('forwarded server.search_articles')
  })

  it('throws a failed host call as an Error the script can catch', async () => {
    const outcome = await run(
      'try { await echo.missing } catch {} ; try { await doc.nope() } catch (e) { return e.message }',
    )
    expect(parsed(outcome).value).toMatch(/not a function/)
    const failed = await run('await server.nothing()', {
      call: async () => JSON.stringify({ error: 'boom' }),
    })
    expect(parsed(failed)).toMatchObject({ ok: false, error: 'Error: boom' })
  })

  it('reports a thrown error and a syntax error', async () => {
    expect(parsed(await run('throw new TypeError("bad")'))).toMatchObject({
      ok: false,
      error: 'TypeError: bad',
    })
    const syntax = await run('return (')
    expect(syntax.status).toBe('error')
    expect(syntax.output).toMatch(/SyntaxError/)
  })

  it('stops a script that runs past its CPU limit', async () => {
    const outcome = await run('while (true) {}', { limits: { cpuMs: 100 } })
    expect(outcome.status).toBe('timeout')
  })

  it('does not count time spent waiting for the host', async () => {
    const outcome = await run(
      'for (let i = 0; i < 3; i++) await slow(); return "done"',
      { limits: { cpuMs: 100 } },
    )
    expect(parsed(outcome).value).toBe('done')
  })

  it('refuses host calls past the limit', async () => {
    const outcome = await run(
      'let n = 0; try { for (;;) { await echo(); n++ } } catch (e) { return [n, e.message] }',
      { limits: { hostCalls: 3 } },
    )
    expect(parsed(outcome).value).toEqual([
      3,
      'A script can make at most 3 calls.',
    ])
  })

  it('hides the host bridge from the script', async () => {
    const outcome = await run(
      'return [typeof __host, typeof __finish, typeof host]',
    )
    expect(parsed(outcome).value).toEqual([
      'undefined',
      'undefined',
      'undefined',
    ])
  })

  it('keeps declarations local to one run but keeps the session', async () => {
    const runner = createQuickJsRunner()
    const limits = CODE_LIMITS
    await runner.run(
      {
        session: 'k',
        setup: prelude,
        source: wrapBody('const kept = 1; globalThis.shared = 2'),
        limits,
      },
      host,
    )
    const second = await runner.run(
      {
        session: 'k',
        setup: prelude,
        source: wrapBody('return [typeof kept, globalThis.shared]'),
        limits,
      },
      host,
    )
    runner.close('k')
    expect(parsed(second).value).toEqual(['undefined', 2])
  })

  it('reports a value that is not JSON', async () => {
    const outcome = await run('const a = {}; a.a = a; return a')
    expect(parsed(outcome)).toMatchObject({
      ok: false,
      error: expect.stringMatching(/not JSON/),
    })
  })

  it('stops a running script when the signal aborts, and ignores its late host reply', async () => {
    const runner = createQuickJsRunner()
    const controller = new AbortController()
    const pending = runner.run(
      {
        session: 'c',
        setup: prelude,
        source: wrapBody('await slow(); return 1'),
        limits: CODE_LIMITS,
      },
      host,
      controller.signal,
    )
    setTimeout(() => controller.abort(), 20)
    const outcome = await pending
    expect(outcome.status).toBe('error')
    expect(outcome.output).toMatch(/cancel/i)
    await new Promise((resolve) => setTimeout(resolve, 200))
    runner.close('c')
  })

  it('answers a second run while one is still going with an error', async () => {
    const runner = createQuickJsRunner()
    const first = runner.run(
      {
        session: 'b',
        setup: prelude,
        source: wrapBody('await slow(); return 1'),
        limits: CODE_LIMITS,
      },
      host,
    )
    const second = await runner.run(
      {
        session: 'b',
        setup: prelude,
        source: wrapBody('return 2'),
        limits: CODE_LIMITS,
      },
      host,
    )
    expect(second.status).toBe('error')
    expect(parsed(await first).value).toBe(1)
    runner.close('b')
  })

  it('stops a script that allocates past its memory limit', async () => {
    const outcome = await run(
      // Typed arrays allocate for real; repeated strings may be kept as ropes and grow slowly.
      'const parts = []; for (;;) parts.push(new Uint8Array(1 << 18))',
      { limits: { memoryBytes: 4 * 1024 * 1024, cpuMs: 5000 } },
    )
    const failed = outcome.status !== 'ok' || parsed(outcome).ok === false
    expect(failed).toBe(true)
    // The faulted session is dropped, not freed; the next session still works.
    expect(parsed(await run('return 1')).value).toBe(1)
  })
})
