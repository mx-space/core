import type { ChatBubble, ToolCallGroupItem } from '@haklex/rich-agent-core'

export type ProcessBubble = Extract<
  ChatBubble,
  { type: 'thinking' } | { type: 'tool_call_group' }
>

export type BubbleSegment<T extends { bubble: ChatBubble }> =
  | { kind: 'process'; entries: (T & { bubble: ProcessBubble })[] }
  | { kind: 'single'; entry: T }

export interface ProcessSummary {
  active: boolean
  failed: number
  thoughts: number
  tools: number
}

export function isProcessBubble(bubble: ChatBubble): bubble is ProcessBubble {
  return bubble.type === 'thinking' || bubble.type === 'tool_call_group'
}

export function segmentBubbles<T extends { bubble: ChatBubble }>(
  entries: T[],
): BubbleSegment<T>[] {
  const segments: BubbleSegment<T>[] = []
  for (const entry of entries) {
    const last = segments.at(-1)
    if (!isProcessBubble(entry.bubble)) {
      segments.push({ entry, kind: 'single' })
      continue
    }
    const processEntry = entry as T & { bubble: ProcessBubble }
    if (last?.kind === 'process') last.entries.push(processEntry)
    else segments.push({ entries: [processEntry], kind: 'process' })
  }
  return segments
}

export function summarizeProcess(bubbles: ProcessBubble[]): ProcessSummary {
  const summary: ProcessSummary = {
    active: false,
    failed: 0,
    thoughts: 0,
    tools: 0,
  }
  const { scripts, hidden } = mergeScriptSteps(toolItems(bubbles))
  for (const bubble of bubbles) {
    if (bubble.type === 'thinking') {
      summary.thoughts++
      if (bubble.isStreaming) summary.active = true
      continue
    }
    for (const item of bubble.items) {
      if (hidden.has(item.id)) continue
      const status = scripts.get(item.id)?.status ?? item.status
      summary.tools++
      if (status === 'error') summary.failed++
      if (status === 'running' || status === 'pending') summary.active = true
    }
  }
  return summary
}

export function thoughtPreview(text: string) {
  const line = text
    .split('\n')
    .map((value) => value.trim())
    .find(Boolean)
  return line ? line.replaceAll(/[*_`#>]+/g, '').trim() : ''
}

export interface MergedScript {
  /** The script id repl handed out, when the script outlived the repl call. */
  script?: string
  status: ToolCallGroupItem['status']
  result?: string
  error?: string
  finishedAt?: number
}

const RUNNING = /^Script running with id (\S+?)\./
const STILL_RUNNING = /^Script \S+ is still running\./

const stillRunning = (text?: string) =>
  Boolean(text && (RUNNING.test(text) || STILL_RUNNING.test(text)))

/**
 * A script that outlives its repl call shows as one step: the polls that wait for it fold into
 * the repl step, which stays running until a poll brings the script's own result.
 */
export function mergeScriptSteps(items: ToolCallGroupItem[]) {
  const scripts = new Map<string, MergedScript>()
  const hidden = new Set<string>()
  const owner = new Map<string, string>()
  for (const item of items) {
    if (item.toolName === 'repl') {
      const script = item.result?.match(RUNNING)?.[1]
      scripts.set(item.id, {
        script,
        status: script ? 'running' : item.status,
        result: item.result,
        error: item.error,
        finishedAt: script ? undefined : item.finishedAt,
      })
      if (script) owner.set(script, item.id)
      continue
    }
    if (item.toolName !== 'poll') continue
    const replId = owner.get(String(item.params.id ?? ''))
    const merged = replId ? scripts.get(replId) : undefined
    if (!replId || !merged) continue
    hidden.add(item.id)
    if (
      item.status === 'running' ||
      item.status === 'pending' ||
      stillRunning(item.result)
    ) {
      scripts.set(replId, { ...merged, status: 'running' })
      continue
    }
    scripts.set(replId, {
      ...merged,
      status: item.status,
      result: item.result,
      error: item.error,
      finishedAt: item.finishedAt,
    })
  }
  return { scripts, hidden }
}

export const toolItems = (bubbles: ProcessBubble[]) =>
  bubbles.flatMap((bubble) =>
    bubble.type === 'tool_call_group' ? bubble.items : [],
  )
