import type { ChatBubble, ToolCallGroupItem } from '@haklex/rich-agent-core'
import { describe, expect, it } from 'vitest'

import {
  mergeScriptSteps,
  segmentBubbles,
  summarizeProcess,
  thoughtPreview,
} from './agent-process'

const thinking = (content: string, isStreaming = false): ChatBubble => ({
  content,
  isStreaming,
  type: 'thinking',
})

const tool = (
  status: ToolCallGroupItem['status'],
  result?: string,
): ToolCallGroupItem =>
  ({
    id: crypto.randomUUID(),
    params: {},
    result,
    status,
    toolName: 'edit',
  }) as ToolCallGroupItem

const group = (...items: ToolCallGroupItem[]): ChatBubble => ({
  id: crypto.randomUUID(),
  items,
  type: 'tool_call_group',
})

const entries = (bubbles: ChatBubble[]) =>
  bubbles.map((bubble, index) => ({ bubble, index }))

describe('segmentBubbles', () => {
  it('merges consecutive thinking and tool groups into one process segment', () => {
    const segments = segmentBubbles(
      entries([
        { content: 'go', type: 'user' },
        thinking('a'),
        group(tool('completed')),
        thinking('b'),
        group(tool('completed'), tool('completed')),
        { content: 'done', streaming: false, type: 'assistant' },
      ]),
    )

    expect(segments.map((segment) => segment.kind)).toEqual([
      'single',
      'process',
      'single',
    ])
    const process = segments[1]
    expect(process.kind === 'process' && process.entries).toHaveLength(4)
  })

  it('starts a new process segment after an assistant reply', () => {
    const segments = segmentBubbles(
      entries([
        thinking('a'),
        { content: 'part', streaming: false, type: 'assistant' },
        group(tool('completed')),
      ]),
    )

    expect(segments.map((segment) => segment.kind)).toEqual([
      'process',
      'single',
      'process',
    ])
  })
})

describe('summarizeProcess', () => {
  it('counts thoughts, tool calls and failures', () => {
    const summary = summarizeProcess([
      thinking('a'),
      group(tool('completed'), tool('error')),
      thinking('b'),
      group(tool('completed')),
    ] as Parameters<typeof summarizeProcess>[0])

    expect(summary).toMatchObject({
      active: false,
      failed: 1,
      thoughts: 2,
      tools: 3,
    })
  })

  it('is active while a thought streams or a tool runs', () => {
    expect(
      summarizeProcess([thinking('a', true)] as Parameters<
        typeof summarizeProcess
      >[0]).active,
    ).toBe(true)
    expect(
      summarizeProcess([group(tool('running'))] as Parameters<
        typeof summarizeProcess
      >[0]).active,
    ).toBe(true)
  })
})

describe('thoughtPreview', () => {
  it('returns the first non-empty line without markdown emphasis', () => {
    expect(thoughtPreview('\n\n**Plan** read each embed\nthen edit')).toBe(
      'Plan read each embed',
    )
  })

  it('returns an empty string for blank text', () => {
    expect(thoughtPreview('  \n ')).toBe('')
  })
})

describe('mergeScriptSteps', () => {
  const tool = (
    id: string,
    toolName: string,
    params: Record<string, unknown>,
    status: string,
    result?: string,
  ) => ({ id, toolName, params, status, result }) as never

  it('folds the polls of a script into the repl step that started it', () => {
    const merged = mergeScriptSteps([
      tool(
        'r1',
        'repl',
        { code: 'x' },
        'completed',
        'Script running with id 2. Call poll with id 2.',
      ),
      tool(
        'p1',
        'poll',
        { id: '2' },
        'completed',
        'Script running with id 2. Call poll with id 2.',
      ),
      tool(
        'p2',
        'poll',
        { id: '2' },
        'completed',
        'Script completed\nResult: 1',
      ),
      tool('r2', 'repl', { code: 'y' }, 'completed', 'Script completed'),
    ])
    expect(merged.hidden).toEqual(new Set(['p1', 'p2']))
    expect(merged.scripts.get('r1')).toMatchObject({
      script: '2',
      status: 'completed',
      result: 'Script completed\nResult: 1',
    })
    expect(merged.scripts.get('r2')).toMatchObject({
      status: 'completed',
      result: 'Script completed',
    })
  })

  it('keeps a script running while its last poll is out or still waiting', () => {
    const waiting = mergeScriptSteps([
      tool(
        'r1',
        'repl',
        {},
        'completed',
        'Script running with id 1. Call poll with id 1.',
      ),
      tool('p1', 'poll', { id: '1' }, 'running'),
    ])
    expect(waiting.scripts.get('r1')?.status).toBe('running')
    const stillRunning = mergeScriptSteps([
      tool(
        'r1',
        'repl',
        {},
        'completed',
        'Script running with id 1. Call poll with id 1.',
      ),
      tool(
        'p1',
        'poll',
        { id: '1' },
        'completed',
        'Script running with id 1. Call poll with id 1.',
      ),
    ])
    expect(stillRunning.scripts.get('r1')?.status).toBe('running')
  })

  it('leaves a poll for an unknown script as its own step', () => {
    const merged = mergeScriptSteps([
      tool(
        'p1',
        'poll',
        { id: '9' },
        'completed',
        'No script 9 in this reply.',
      ),
    ])
    expect(merged.hidden.size).toBe(0)
  })
})
