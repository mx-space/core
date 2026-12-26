/** What a running repl script is doing, for the editor's trace; the model never sees these. */
export type ScriptProgressEvent =
  | { type: 'start'; script: string; toolCallId?: string; at: number }
  | {
      type: 'call'
      script: string
      index: number
      name: string
      summary: string
      at: number
    }
  | { type: 'call-end'; script: string; index: number; ok: boolean; at: number }
  | { type: 'log'; script: string; line: string }
  | { type: 'end'; script: string; ok: boolean; at: number }

const SUMMARY_CHARS = 60

/** One short line for a call's arguments: the first string as is, else its JSON. */
export function summarizeArgs(args: unknown[]) {
  const [first] = args
  if (first === undefined) return ''
  let text: string
  if (typeof first === 'string') text = first
  else {
    try {
      text = JSON.stringify(first) ?? ''
    } catch {
      text = String(first)
    }
  }
  text = text.replaceAll(/\s+/g, ' ').trim()
  return text.length > SUMMARY_CHARS ? `${text.slice(0, SUMMARY_CHARS)}…` : text
}
