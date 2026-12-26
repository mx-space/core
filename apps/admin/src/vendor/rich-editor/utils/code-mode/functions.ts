import type { AgentToolResult } from '@haklex/rich-agent-core'

export interface CodeImage {
  url: string
  mimeType: string
}

export interface CodeFunctionContext {
  /** Shows an image to the model with the script's result. Returns false when the result is full. */
  addImage: (image: CodeImage) => boolean
}

/** A function a code-mode script can call: `doc.read(...)` is name 'doc.read'. Arguments arrive as the positional list the script passed. */
export interface CodeFunction {
  name: string
  /** One TypeScript method line without the namespace, e.g. `read(ids?: string[]): Promise<Block[]>`. */
  signature: string
  /** A short comment after the signature. */
  note?: string
  run: (args: unknown[], context: CodeFunctionContext) => unknown
  /**
   * Source of an async function that runs inside the sandbox in place of the plain host call:
   * `(call, ...args) => …`, where call(...hostArgs) runs `run` on the host. For work that must
   * stay under the sandbox's limits, such as a pattern the model wrote.
   */
  sandbox?: string
  /** Runs beside other calls instead of after them: for slow work that does not touch the workspace (generate_image). */
  concurrent?: boolean
}

/** What a workspace adds to a script's result once the script settles: document edits and a note about them. */
export type ScriptProjection = Pick<
  Extract<AgentToolResult, { ok: true }>,
  'operations' | 'operationsMode'
> & { note?: string }
