import type { CodeHost, CodeHostCall, CodeOutcome, CodeRequest } from './types'
import type { FromWorker, ToWorker } from './worker-protocol'

export interface WorkerLike {
  postMessage: (message: ToWorker) => void
  onmessage: ((event: { data: FromWorker }) => void) | null
  /** A worker whose script or wasm fails to load reports it here and never answers. */
  onerror?: ((event: unknown) => void) | null
  onmessageerror?: ((event: unknown) => void) | null
  terminate: () => void
}

const spawnModuleWorker = (): WorkerLike =>
  new Worker(new URL('./worker.ts', import.meta.url), {
    type: 'module',
    name: 'code-mode',
  }) as unknown as WorkerLike

interface PendingRun {
  call: CodeHostCall
  onLog?: (line: string) => void
  resolve: (outcome: CodeOutcome) => void
}

const CANCELLED: CodeOutcome = {
  status: 'error',
  output: 'The script was cancelled.',
}

/**
 * Runs scripts in a module worker. The page answers host calls; a cancelled
 * or timed-out run terminates the worker, and the next run starts a new one.
 */
export function createWorkerCodeHost(
  spawn: () => WorkerLike = spawnModuleWorker,
): CodeHost & { dispose: () => void } {
  let worker: WorkerLike | null = null
  let nextRun = 0
  const runs = new Map<number, PendingRun>()

  const stop = (outcome: CodeOutcome = CANCELLED) => {
    worker?.terminate()
    worker = null
    const waiting = [...runs.values()]
    runs.clear()
    for (const run of waiting) run.resolve(outcome)
  }

  const ensure = () => {
    if (worker) return worker
    const created = spawn()
    const fail = (event: unknown) => {
      if (worker !== created) return
      const detail = (event as { message?: string } | null)?.message
      stop({
        status: 'error',
        output: `The script engine could not start${detail ? `: ${detail}` : ''}. Reloading the page may fix it.`,
      })
    }
    created.onerror = fail
    created.onmessageerror = fail
    created.onmessage = ({ data }) => {
      if (worker !== created) return
      const run = runs.get(data.id)
      if (!run) return
      if (data.type === 'log') {
        run.onLog?.(data.line)
        return
      }
      if (data.type === 'outcome') {
        runs.delete(data.id)
        run.resolve(data.outcome)
        if (data.outcome.status === 'timeout') stop()
        return
      }
      void run
        .call(data.name, data.args)
        .catch((error: Error) =>
          JSON.stringify({ error: error?.message ?? String(error) }),
        )
        .then((reply) => {
          if (worker === created && runs.has(data.id))
            created.postMessage({ type: 'reply', callId: data.callId, reply })
        })
    }
    worker = created
    return created
  }

  const run = (
    request: CodeRequest,
    call: CodeHostCall,
    signal?: AbortSignal,
    onLog?: (line: string) => void,
  ) => {
    if (signal?.aborted) return Promise.resolve(CANCELLED)
    const id = ++nextRun
    const target = ensure()
    return new Promise<CodeOutcome>((resolve) => {
      const onAbort = () => {
        if (runs.has(id)) stop()
      }
      runs.set(id, {
        call,
        onLog,
        resolve: (outcome) => {
          signal?.removeEventListener('abort', onAbort)
          resolve(outcome)
        },
      })
      signal?.addEventListener('abort', onAbort, { once: true })
      target.postMessage({ type: 'run', id, request })
    })
  }

  return {
    run,
    close: (session) => worker?.postMessage({ type: 'close', session }),
    dispose: () => stop(),
  }
}
