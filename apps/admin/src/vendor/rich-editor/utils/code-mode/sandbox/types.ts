export interface CodeLimits {
  /** Script time per run, not counting time spent waiting for host calls. */
  cpuMs: number
  /** Host calls per run. */
  hostCalls: number
  /** Heap for the whole session. */
  memoryBytes: number
}

export const CODE_LIMITS: CodeLimits = {
  cpuMs: 5000,
  hostCalls: 50,
  memoryBytes: 32 * 1024 * 1024,
}

/**
 * One run in a session. The engine keeps one context per session: the first
 * run evaluates setup, which installs the functions; every run evaluates
 * source as global code, which hands the script to __run.
 */
export interface CodeRequest {
  session: string
  setup: string
  source: string
  limits: CodeLimits
}

export interface CodeOutcome {
  status: 'ok' | 'error' | 'timeout'
  /** The JSON the prelude reports for ok; the engine's message otherwise. */
  output: string
}

/** Answers one call from the script: the function name, a JSON array of arguments, and a JSON `{ value }` or `{ error }` back. */
export type CodeHostCall = (
  name: string,
  argumentsJSON: string,
) => Promise<string>

export interface CodeHost {
  run: (
    request: CodeRequest,
    call: CodeHostCall,
    signal?: AbortSignal,
    /** Each console line as the script logs it, before the run ends. */
    onLog?: (line: string) => void,
  ) => Promise<CodeOutcome>
  /** Ends the session, stopping a script that is still running. */
  close: (session: string) => void
}
