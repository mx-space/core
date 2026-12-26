// @vitest-environment node
import { describe, expect, it } from 'vitest'

import { buildPrelude, wrapBody } from './prelude'
import { createWorkerCodeHost, type WorkerLike } from './worker-host'
import {
  type FromWorker,
  serveCodeRunner,
  type ToWorker,
} from './worker-protocol'
import { CODE_LIMITS } from './types'

// A worker that runs the real runner on this thread, with messages crossing asynchronously.
function inProcessWorker() {
  const spawned: { terminated: boolean }[] = []
  const spawn = (): WorkerLike => {
    const state = { terminated: false }
    spawned.push(state)
    const inside = {
      onmessage: null as ((event: { data: ToWorker }) => void) | null,
      postMessage: (message: FromWorker) => {
        queueMicrotask(() => {
          if (!state.terminated) worker.onmessage?.({ data: message })
        })
      },
    }
    const worker: WorkerLike = {
      onmessage: null,
      postMessage: (message: ToWorker) =>
        queueMicrotask(() => {
          if (!state.terminated) inside.onmessage?.({ data: message })
        }),
      terminate: () => {
        state.terminated = true
      },
    }
    serveCodeRunner(inside)
    return worker
  }
  return { spawn, spawned }
}

const setup = buildPrelude({ names: ['echo', 'never'] })
const request = (code: string, session = 's') => ({
  session,
  setup,
  source: wrapBody(code),
  limits: CODE_LIMITS,
})

describe('createWorkerCodeHost', () => {
  it('runs a script in the worker and answers its host calls from the page', async () => {
    const fake = inProcessWorker()
    const host = createWorkerCodeHost(fake.spawn)
    const outcome = await host.run(
      request('return await echo(2)'),
      async (name, args) => JSON.stringify({ value: `${name}:${args}` }),
    )
    expect(JSON.parse(outcome.output).value).toBe('echo:[2]')
    expect(fake.spawned).toHaveLength(1)
  })

  it('passes console lines from the worker as they are logged', async () => {
    const fake = inProcessWorker()
    const host = createWorkerCodeHost(fake.spawn)
    const lines: string[] = []
    await host.run(
      request('console.log("one"); await echo(1); console.log("two")'),
      async () => JSON.stringify({ value: 1 }),
      undefined,
      (line) => lines.push(line),
    )
    expect(lines).toEqual(['one', 'two'])
  })

  it('keeps one worker for later runs', async () => {
    const fake = inProcessWorker()
    const host = createWorkerCodeHost(fake.spawn)
    const call = async () => JSON.stringify({ value: 1 })
    await host.run(request('return 1'), call)
    await host.run(request('return 2'), call)
    expect(fake.spawned).toHaveLength(1)
  })

  it('terminates the worker on cancel and starts a new one for the next run', async () => {
    const fake = inProcessWorker()
    const host = createWorkerCodeHost(fake.spawn)
    const controller = new AbortController()
    const pending = host.run(
      request('await never(); return 1'),
      () => new Promise<string>(() => {}),
      controller.signal,
    )
    setTimeout(() => controller.abort(), 10)
    const outcome = await pending
    expect(outcome).toMatchObject({
      status: 'error',
      output: expect.stringMatching(/cancel/i),
    })
    expect(fake.spawned[0].terminated).toBe(true)
    const next = await host.run(request('return 3', 't'), async () => '{}')
    expect(JSON.parse(next.output).value).toBe(3)
    expect(fake.spawned).toHaveLength(2)
  })

  it('terminates the worker after a timeout so the stopped engine is released', async () => {
    const fake = inProcessWorker()
    const host = createWorkerCodeHost(fake.spawn)
    const outcome = await host.run(
      { ...request('while (true) {}'), limits: { ...CODE_LIMITS, cpuMs: 50 } },
      async () => '{}',
    )
    expect(outcome.status).toBe('timeout')
    expect(fake.spawned[0].terminated).toBe(true)
  })

  it('answers runs still waiting when the worker dies', async () => {
    const fake = inProcessWorker()
    const host = createWorkerCodeHost(fake.spawn)
    const pending = host.run(
      request('await never()'),
      () => new Promise<string>(() => {}),
    )
    setTimeout(() => host.dispose(), 10)
    expect((await pending).status).toBe('error')
  })
})

describe('createWorkerCodeHost when the worker fails', () => {
  it('answers a pending run with an error and starts a new worker next time', async () => {
    const workers: Array<
      WorkerLike & { onerror?: ((event: unknown) => void) | null }
    > = []
    const spawn = () => {
      const worker: WorkerLike & {
        onerror?: ((event: unknown) => void) | null
      } = {
        onmessage: null,
        onerror: null,
        postMessage: () => {},
        terminate: () => {},
      }
      workers.push(worker)
      return worker
    }
    const host = createWorkerCodeHost(spawn)
    const pending = host.run(
      {
        session: 's',
        setup: buildPrelude({ names: [] }),
        source: wrapBody('return 1'),
        limits: CODE_LIMITS,
      },
      async () => '{}',
    )
    workers[0].onerror?.({ message: 'Failed to fetch worker' })
    await expect(pending).resolves.toMatchObject({
      status: 'error',
      output: expect.stringMatching(/engine could not start/),
    })
    void host.run(
      {
        session: 's',
        setup: buildPrelude({ names: [] }),
        source: wrapBody('return 1'),
        limits: CODE_LIMITS,
      },
      async () => '{}',
    )
    expect(workers).toHaveLength(2)
  })
})
