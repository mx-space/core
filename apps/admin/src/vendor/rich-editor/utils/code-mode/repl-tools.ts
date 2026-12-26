import type { AgentToolConfig, AgentToolResult } from '@haklex/rich-agent-core'

import type { CodeFunction, CodeImage, ScriptProjection } from './functions'
import { buildPrelude, wrapBody } from './sandbox/prelude'
import { type ScriptProgressEvent, summarizeArgs } from './script-progress'
import {
  CODE_LIMITS,
  type CodeHost,
  type CodeLimits,
  type CodeOutcome,
} from './sandbox/types'

export const REPL_TOOL = 'repl'
export const POLL_TOOL = 'poll'
export const FORWARDED_NAMESPACE = 'server'

// The core ws schema rejects a tool result with more images than this.
const MAX_IMAGES = 8

export interface ReplToolsOptions {
  functions: CodeFunction[]
  /** The engine, or a factory for it so the worker starts on the first script. */
  host: CodeHost | (() => CodeHost)
  description: string
  /** Runs a server.* function; without it they are unavailable. */
  forward?: (name: string, args: unknown[]) => Promise<unknown>
  /** Called once per script when it settles, ok or not: the document workspace projects its edits here. */
  finish?: () => Promise<ScriptProjection>
  limits?: CodeLimits
  waitMs?: number
  pollMs?: number
  outputChars?: number
  /** What a running script is doing, for the editor's trace. */
  onProgress?: (event: ScriptProgressEvent) => void
  /** The tool call the next repl belongs to, so the trace can attach a script to its step. */
  currentCallId?: () => string | undefined
}

type Delivered = Extract<AgentToolResult, { ok: true }> & {
  images?: CodeImage[]
}

interface Script {
  id: string
  done: Promise<Delivered>
  result?: Delivered
  /** The model has seen the result, through repl or poll. */
  delivered?: boolean
}

/** A finished script the model never polled rides along with the next result, edits and all. */
function withUnpolled(
  earlier: Script,
  result: AgentToolResult,
): AgentToolResult {
  const before = earlier.result!
  if (!result.ok) return result
  const images = [
    ...(before.images ?? []),
    ...((result as Delivered).images ?? []),
  ]
  return {
    ...result,
    content: `Script ${earlier.id} finished before this one and was not polled:\n${before.content}\n\n${result.content}`,
    ...(result.operations
      ? {}
      : before.operations
        ? {
            operations: before.operations,
            operationsMode: before.operationsMode,
          }
        : {}),
    ...(images.length ? { images } : {}),
  } as AgentToolResult
}

const cut = (text: string, limit: number) =>
  text.length <= limit
    ? text
    : `${text.slice(0, limit)}…[truncated ${text.length - limit} characters]`

const message = (error: unknown) =>
  error instanceof Error ? error.message : String(error)

function describeOutcome(outcome: CodeOutcome): string {
  if (outcome.status === 'timeout')
    return `Script failed\nError: ${outcome.output} Do less work per call.`
  if (outcome.status === 'error')
    return `Script failed\nError: ${outcome.output}`
  let parsed: { ok: boolean; value?: unknown; error?: string; logs?: string[] }
  try {
    parsed = JSON.parse(outcome.output)
  } catch {
    return 'Script failed\nError: The script did not finish.'
  }
  const logs = parsed.logs?.length ? `\nLogs:\n${parsed.logs.join('\n')}` : ''
  if (!parsed.ok) return `Script failed\nError: ${parsed.error}${logs}`
  const value =
    parsed.value === null || parsed.value === undefined
      ? logs
        ? ''
        : '\nNothing was returned. End the script with return <value> to get a value back.'
      : `\nResult: ${JSON.stringify(parsed.value)}`
  return `Script completed${value}${logs}`
}

const outcomeOk = (outcome: CodeOutcome) => {
  if (outcome.status !== 'ok') return false
  try {
    return (JSON.parse(outcome.output) as { ok?: boolean }).ok === true
  } catch {
    return false
  }
}

/** The model's two tools: repl runs a script, poll waits for one still running. */
export function createReplTools(options: ReplToolsOptions) {
  const functions = new Map(options.functions.map((fn) => [fn.name, fn]))
  const prelude = buildPrelude({
    names: [...functions.keys()],
    forward: options.forward ? [FORWARDED_NAMESPACE] : [],
    wrappers: Object.fromEntries(
      options.functions.flatMap((fn) =>
        fn.sandbox ? [[fn.name, fn.sandbox]] : [],
      ),
    ),
  })
  const limits = options.limits ?? CODE_LIMITS
  const waitMs = options.waitMs ?? 10_000
  const pollMs = options.pollMs ?? 30_000
  const outputChars = options.outputChars ?? 16_000
  let host: CodeHost | null = null
  const engine = () =>
    (host ??=
      typeof options.host === 'function' ? options.host() : options.host)

  let generation = 0
  let session = 'run-0'
  let next = 0
  let current: Script | null = null

  const endRun = () => {
    host?.close(session)
    current = null
  }
  const beginRun = () => {
    endRun()
    session = `run-${++generation}`
    next = 0
  }

  const start = (code: string): Script => {
    const images: CodeImage[] = []
    let refused = 0
    const context = {
      addImage: (image: CodeImage) => {
        if (images.length >= MAX_IMAGES) {
          refused += 1
          return false
        }
        images.push(image)
        return true
      },
    }
    let queue: Promise<void> = Promise.resolve()
    const emit = (event: ScriptProgressEvent) => {
      try {
        options.onProgress?.(event)
      } catch {
        // The trace must never break a script.
      }
    }
    let calls = 0
    const call = async (name: string, argsJSON: string) => {
      const index = calls++
      emit({
        type: 'call',
        script: script.id,
        index,
        name,
        summary: summarizeArgs(JSON.parse(argsJSON) as unknown[]),
        at: Date.now(),
      })
      const reply = await dispatch(name, argsJSON)
      emit({
        type: 'call-end',
        script: script.id,
        index,
        ok: !reply.startsWith('{"error"'),
        at: Date.now(),
      })
      return reply
    }
    const dispatch = async (name: string, argsJSON: string) => {
      const args = JSON.parse(argsJSON) as unknown[]
      try {
        if (name.startsWith(`${FORWARDED_NAMESPACE}.`) && options.forward) {
          return JSON.stringify({
            value:
              (await options.forward(
                name.slice(FORWARDED_NAMESPACE.length + 1),
                args,
              )) ?? null,
          })
        }
        const fn = functions.get(name)
        if (!fn) return JSON.stringify({ error: `${name} is not available.` })
        if (fn.concurrent)
          return JSON.stringify({
            value: (await fn.run(args, context)) ?? null,
          })
        // Workspace calls run one at a time, in the order the script made them: a doc.edit the
        // model did not await still lands before the doc.read after it, and no edit overwrites another.
        const turn = queue.then(() => fn.run(args, context))
        queue = turn.then(
          () => {},
          () => {},
        )
        return JSON.stringify({ value: (await turn) ?? null })
      } catch (error) {
        return JSON.stringify({ error: message(error) })
      }
    }
    const script: Script = {
      id: String(++next),
      done: Promise.resolve({ ok: true, content: '' }),
    }
    const owner = session
    emit({
      type: 'start',
      script: script.id,
      toolCallId: options.currentCallId?.(),
      at: Date.now(),
    })
    script.done = engine()
      .run(
        { session: owner, setup: prelude, source: wrapBody(code), limits },
        call,
        undefined,
        (line) => emit({ type: 'log', script: script.id, line }),
      )
      .catch((error): CodeOutcome => ({
        status: 'error',
        output: message(error),
      }))
      .then(async (outcome) => {
        // Calls the script started but did not await still finish before the edits are projected.
        await queue
        let projection: ScriptProjection = {}
        try {
          projection = (await options.finish?.()) ?? {}
        } catch (error) {
          projection = { note: message(error) }
        }
        const { note, ...edits } = projection
        const notes = [
          describeOutcome(outcome),
          refused
            ? `${refused} images were not shown: one script shows at most ${MAX_IMAGES} images.`
            : '',
          note ?? '',
        ].filter(Boolean)
        const result: Delivered = {
          ok: true,
          content: cut(notes.join('\n'), outputChars),
          ...edits,
          ...(images.length ? { images } : {}),
        }
        script.result = result
        emit({
          type: 'end',
          script: script.id,
          ok: outcomeOk(outcome),
          at: Date.now(),
        })
        return result
      })
    return script
  }

  const wait = async (script: Script, ms: number): Promise<AgentToolResult> => {
    let timer: ReturnType<typeof setTimeout> | undefined
    const late = new Promise<null>((resolve) => {
      timer = setTimeout(() => resolve(null), ms)
    })
    try {
      const result = await Promise.race([script.done, late])
      if (result) script.delivered = true
      return (
        result ?? {
          ok: true,
          content: `Script running with id ${script.id}. Call poll with id ${script.id}.`,
        }
      )
    } finally {
      clearTimeout(timer)
    }
  }

  const repl: AgentToolConfig = {
    name: REPL_TOOL,
    description: options.description,
    parameters: {
      type: 'object',
      required: ['code'],
      properties: { code: { type: 'string' } },
    },
    describeCall: (params) => {
      const code = String(
        (params as { code?: unknown } | null)?.code ?? '',
      ).trim()
      const line = code.split('\n').find((text) => text.trim()) ?? REPL_TOOL
      return line.length > 60 ? `${line.slice(0, 60)}…` : line
    },
    execute: async (params) => {
      const code = (params as { code?: unknown } | null)?.code
      if (typeof code !== 'string' || !code.trim()) {
        return {
          ok: false,
          error: {
            error: 'invalid_params',
            message: 'code must be a non-empty string',
          },
        }
      }
      if (current && !current.result) {
        return {
          ok: true,
          content: `Script ${current.id} is still running. Call poll with id ${current.id} first.`,
        }
      }
      const unpolled = current?.result && !current.delivered ? current : null
      current = start(code)
      const result = await wait(current, waitMs)
      if (!unpolled) return result
      unpolled.delivered = true
      return withUnpolled(unpolled, result)
    },
  }

  const poll: AgentToolConfig = {
    name: POLL_TOOL,
    description: 'Waits for a running repl script and returns its result.',
    parameters: {
      type: 'object',
      required: ['id'],
      properties: { id: { type: 'string' } },
    },
    describeCall: (params) =>
      `poll ${String((params as { id?: unknown } | null)?.id ?? '')}`,
    execute: async (params) => {
      const id = String((params as { id?: unknown } | null)?.id ?? '')
      if (!current || current.id !== id)
        return { ok: true, content: `No script ${id} in this reply.` }
      return wait(current, pollMs)
    },
  }

  /** Ends the run and stops the engine (the worker), for when the editor goes away. */
  const dispose = () => {
    endRun()
    ;(host as (CodeHost & { dispose?: () => void }) | null)?.dispose?.()
    host = null
  }

  return { repl, poll, beginRun, endRun, dispose }
}
