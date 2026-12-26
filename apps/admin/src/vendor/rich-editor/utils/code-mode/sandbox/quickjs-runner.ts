import variant from '@jitl/quickjs-ng-wasmfile-release-sync'
import {
  newQuickJSWASMModuleFromVariant,
  type QuickJSContext,
  type QuickJSDeferredPromise,
  type QuickJSHandle,
  type QuickJSRuntime,
  type QuickJSWASMModule,
} from 'quickjs-emscripten-core'

import type {
  CodeHost,
  CodeHostCall,
  CodeLimits,
  CodeOutcome,
  CodeRequest,
} from './types'

let quickjs: Promise<QuickJSWASMModule> | null = null

/** Loads the wasm once per page or worker. */
export const loadQuickJs = () =>
  (quickjs ??= newQuickJSWASMModuleFromVariant(variant).catch((error) => {
    // A failed load (a network error, a deploy that moved the wasm) is tried again next time.
    quickjs = null
    throw error
  }))

const STACK_BYTES = 1024 * 1024

interface Run {
  call: CodeHostCall
  onLog?: (line: string) => void
  limits: CodeLimits
  hostCalls: number
  pendingHost: number
  usedMs: number
  sliceStart: number | null
  timedOut: boolean
  done: boolean
  finish: (outcome: CodeOutcome) => void
}

interface Session {
  runtime: QuickJSRuntime
  vm: QuickJSContext
  current: Run | null
  deferreds: Set<QuickJSDeferredPromise>
  depth: number
  closed: boolean
  disposed: boolean
  /** The engine ran out of memory or was interrupted: freeing it would abort the shared wasm module, so it is dropped instead. */
  faulted: boolean
}

const now = () => performance.now()

function errorText(vm: QuickJSContext, handle: QuickJSHandle) {
  const value = vm.dump(handle) as { name?: string; message?: string } | string
  if (value && typeof value === 'object' && value.message !== undefined) {
    return value.name ? `${value.name}: ${value.message}` : value.message
  }
  return String(value)
}

/** Runs scripts in QuickJS on this thread; the worker host wraps it for the browser. */
export function createQuickJsRunner(): CodeHost {
  const sessions = new Map<string, Session>()
  const opening = new Map<string, Promise<Session>>()

  const dispose = (session: Session) => {
    if (session.disposed || session.depth > 0) return
    session.disposed = true
    if (session.faulted) return
    for (const deferred of session.deferreds) deferred.dispose()
    session.deferreds.clear()
    session.vm.dispose()
    session.runtime.dispose()
  }

  const complete = (session: Session, run: Run, outcome: CodeOutcome) => {
    if (run.done) return
    run.done = true
    if (session.current === run) session.current = null
    run.finish(outcome)
  }

  const fail = (session: Session, run: Run, message: string) => {
    if (
      run.timedOut ||
      /out of memory|interrupted|stack overflow/i.test(message)
    )
      session.faulted = true
    complete(
      session,
      run,
      run.timedOut
        ? {
            status: 'timeout',
            output: `The script passed its ${run.limits.cpuMs} ms time limit and was stopped.`,
          }
        : { status: 'error', output: message },
    )
  }

  // Every entry into the VM counts toward the run's CPU time; the interrupt handler reads it.
  const enter = <T>(session: Session, run: Run, fn: () => T): T => {
    run.sliceStart = now()
    session.depth += 1
    try {
      return fn()
    } finally {
      session.depth -= 1
      run.usedMs += now() - run.sliceStart
      run.sliceStart = null
      if (session.closed) dispose(session)
    }
  }

  const pump = (session: Session, run: Run) => {
    if (run.done || session.disposed) return
    const result = enter(session, run, () =>
      session.runtime.executePendingJobs(),
    )
    if (result.error) {
      const message = errorText(session.vm, result.error)
      result.error.dispose()
      fail(session, run, message)
      return
    }
    if (!run.done && run.pendingHost === 0) {
      fail(
        session,
        run,
        'The script is waiting for a promise that never settles.',
      )
    }
  }

  const close = (id: string) => {
    const session = sessions.get(id)
    sessions.delete(id)
    if (!session || session.closed) return
    session.closed = true
    if (session.current)
      complete(session, session.current, {
        status: 'error',
        output: 'The script was cancelled.',
      })
    dispose(session)
  }

  const open = async (id: string, request: CodeRequest): Promise<Session> => {
    const existing = sessions.get(id)
    if (existing) return existing
    const pending = opening.get(id)
    if (pending) return pending
    const created = (async () => {
      const module = await loadQuickJs()
      const runtime = module.newRuntime()
      runtime.setMemoryLimit(request.limits.memoryBytes)
      runtime.setMaxStackSize(STACK_BYTES)
      const vm = runtime.newContext()
      const session: Session = {
        runtime,
        vm,
        current: null,
        deferreds: new Set(),
        depth: 0,
        closed: false,
        disposed: false,
        faulted: false,
      }
      runtime.setInterruptHandler(() => {
        const run = session.current
        if (!run || run.sliceStart === null) return false
        if (run.usedMs + (now() - run.sliceStart) <= run.limits.cpuMs)
          return false
        run.timedOut = true
        return true
      })

      const hostFn = vm.newFunction('__host', (nameHandle, argsHandle) => {
        const run = session.current
        const name = vm.getString(nameHandle)
        const args = vm.getString(argsHandle)
        const deferred = vm.newPromise()
        session.deferreds.add(deferred)
        const settle = (reply: string) => {
          if (session.disposed || !session.deferreds.has(deferred)) return
          session.deferreds.delete(deferred)
          // A reply for a run that already ended must not resume its script inside the next run.
          if (!run || run.done) {
            deferred.dispose()
            return
          }
          run.pendingHost -= 1
          const value = vm.newString(reply)
          deferred.resolve(value)
          value.dispose()
          deferred.dispose()
          pump(session, run)
        }
        if (!run) {
          queueMicrotask(() =>
            settle(JSON.stringify({ error: 'No script is running.' })),
          )
        } else if (++run.hostCalls > run.limits.hostCalls) {
          run.pendingHost += 1
          queueMicrotask(() =>
            settle(
              JSON.stringify({
                error: `A script can make at most ${run.limits.hostCalls} calls.`,
              }),
            ),
          )
        } else {
          run.pendingHost += 1
          run
            .call(name, args)
            .then(settle, (error: Error) =>
              settle(
                JSON.stringify({ error: error?.message ?? String(error) }),
              ),
            )
        }
        return deferred.handle
      })
      vm.setProp(vm.global, '__host', hostFn)
      hostFn.dispose()

      const finishFn = vm.newFunction('__finish', (jsonHandle) => {
        const run = session.current
        if (!run || run.done) return
        if (run.timedOut) return fail(session, run, '')
        const output = vm.getString(jsonHandle)
        if (/out of memory|stack overflow/i.test(output)) session.faulted = true
        complete(session, run, { status: 'ok', output })
      })
      vm.setProp(vm.global, '__finish', finishFn)
      finishFn.dispose()

      const logFn = vm.newFunction('__log', (lineHandle) => {
        const run = session.current
        if (run && !run.done) run.onLog?.(vm.getString(lineHandle))
      })
      vm.setProp(vm.global, '__log', logFn)
      logFn.dispose()

      const setup = vm.evalCode(request.setup, 'prelude.js')
      if (setup.error) {
        const message = errorText(vm, setup.error)
        setup.error.dispose()
        vm.dispose()
        runtime.dispose()
        throw new Error(`The prelude failed: ${message}`)
      }
      setup.value.dispose()
      sessions.set(id, session)
      return session
    })()
    opening.set(id, created)
    try {
      return await created
    } finally {
      opening.delete(id)
    }
  }

  const run = async (
    request: CodeRequest,
    call: CodeHostCall,
    signal?: AbortSignal,
    onLog?: (line: string) => void,
  ): Promise<CodeOutcome> => {
    const session = await open(request.session, request)
    if (session.current)
      return { status: 'error', output: 'Another script is still running.' }
    if (signal?.aborted)
      return { status: 'error', output: 'The script was cancelled.' }
    return new Promise<CodeOutcome>((resolve) => {
      const current: Run = {
        call,
        onLog,
        limits: request.limits,
        hostCalls: 0,
        pendingHost: 0,
        usedMs: 0,
        sliceStart: null,
        timedOut: false,
        done: false,
        finish: (outcome) => {
          signal?.removeEventListener('abort', onAbort)
          // A stopped script may still hold promises in the context; start the next run on a fresh one.
          if (outcome.status !== 'ok') close(request.session)
          resolve(outcome)
        },
      }
      const onAbort = () =>
        complete(session, current, {
          status: 'error',
          output: 'The script was cancelled.',
        })
      signal?.addEventListener('abort', onAbort, { once: true })
      session.current = current
      const result = enter(session, current, () =>
        session.vm.evalCode(request.source, 'script.js'),
      )
      if (result.error) {
        const message = errorText(session.vm, result.error)
        result.error.dispose()
        fail(session, current, message)
        return
      }
      result.value.dispose()
      pump(session, current)
    })
  }

  return { run, close }
}
