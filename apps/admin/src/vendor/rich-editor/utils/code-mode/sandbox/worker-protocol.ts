import { createQuickJsRunner } from './quickjs-runner'
import type { CodeHost, CodeOutcome, CodeRequest } from './types'

export type ToWorker =
  | { type: 'run'; id: number; request: CodeRequest }
  | { type: 'reply'; callId: number; reply: string }
  | { type: 'close'; session: string }

export type FromWorker =
  | { type: 'call'; id: number; callId: number; name: string; args: string }
  | { type: 'outcome'; id: number; outcome: CodeOutcome }
  | { type: 'log'; id: number; line: string }

export interface MessagePortLike<In, Out> {
  postMessage: (message: Out) => void
  onmessage: ((event: { data: In }) => void) | null
}

/** The worker side: runs scripts and turns each host call into a message to the page. */
export function serveCodeRunner(
  port: MessagePortLike<ToWorker, FromWorker>,
  runner: CodeHost = createQuickJsRunner(),
) {
  let nextCall = 0
  const waiting = new Map<number, (reply: string) => void>()
  port.onmessage = ({ data }) => {
    switch (data.type) {
      case 'run': {
        const { id, request } = data
        void runner
          .run(
            request,
            (name, args) =>
              new Promise<string>((resolve) => {
                const callId = ++nextCall
                waiting.set(callId, resolve)
                port.postMessage({ type: 'call', id, callId, name, args })
              }),
            undefined,
            (line) => port.postMessage({ type: 'log', id, line }),
          )
          .catch((error: Error): CodeOutcome => ({
            status: 'error',
            output: error?.message ?? String(error),
          }))
          .then((outcome) => port.postMessage({ type: 'outcome', id, outcome }))
        return
      }
      case 'reply': {
        const resolve = waiting.get(data.callId)
        waiting.delete(data.callId)
        resolve?.(data.reply)
        return
      }
      case 'close': {
        runner.close(data.session)
      }
    }
  }
}
