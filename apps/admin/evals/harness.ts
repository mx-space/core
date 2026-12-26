import type { AgentToolConfig } from '@haklex/rich-agent-core'
import type { AgentFileSnapshot } from '@mx-space/ai'
import { convertJsonSchemaToTypeBox } from '@mx-space/ai/runtime'

import {
  reconcileFiles,
  recordFiles,
} from '../../core/src/modules/ai/ai-agent/ai-agent-vfs'

// A small stand-in for AiAgentRunService: the same system join, the same file
// reminders and the same tool-result shape, without Nest or a database.

export const MAX_MODEL_CALLS = 40

export interface EvalUsage {
  calls: number
  input: number
  output: number
  cacheRead: number
  cacheWrite: number
}

export interface EvalWorkspace {
  tools: AgentToolConfig[]
  system: string[]
  beginRun: () => void
  snapshotFiles: () => AgentFileSnapshot[]
  touchedFiles: (toolName: string) => AgentFileSnapshot[]
}

type Content = { type: 'text'; text: string } | Record<string, unknown>

export type EvalMessage =
  | { role: 'user'; content: string; timestamp: number }
  | {
      role: 'assistant'
      content: Content[]
      usage?: Partial<{
        input: number
        output: number
        cacheRead: number
        cacheWrite: number
      }>
      stopReason?: string
      [key: string]: unknown
    }
  | {
      role: 'toolResult'
      toolCallId: string
      toolName: string
      content: { type: 'text'; text: string }[]
      isError: boolean
      timestamp: number
    }

export type EvalStreamEvent =
  | { type: 'done'; message: Extract<EvalMessage, { role: 'assistant' }> }
  | {
      type: 'error'
      error: Extract<EvalMessage, { role: 'assistant' }> & {
        errorMessage?: string
      }
    }
  | { type: string; [key: string]: unknown }

export interface EvalModel {
  name: string
  stream: (request: {
    messages: EvalMessage[]
    systemPrompt?: string
    tools: { name: string; description: string; parameters: unknown }[]
    sessionId: string
  }) => AsyncIterable<EvalStreamEvent>
}

export interface EvalCall {
  name: string
  arguments: Record<string, unknown>
  isError: boolean
  content: string
}

export interface EvalTurnResult {
  status: 'complete' | 'failed'
  error?: string
  usage: EvalUsage
  calls: EvalCall[]
  reply: string
}

type ToolCallBlock = {
  type: 'toolCall'
  id: string
  name: string
  arguments: Record<string, unknown>
}

const isToolCall = (block: Content): block is ToolCallBlock =>
  (block as { type?: string }).type === 'toolCall'

export async function runTurn(options: {
  model: EvalModel
  workspace: EvalWorkspace
  user: string
  sessionId: string
}): Promise<EvalTurnResult> {
  const { model, workspace } = options
  const usage: EvalUsage = {
    calls: 0,
    input: 0,
    output: 0,
    cacheRead: 0,
    cacheWrite: 0,
  }
  const calls: EvalCall[] = []
  const toolMap = new Map(workspace.tools.map((tool) => [tool.name, tool]))
  const tools = workspace.tools.map((tool) => ({
    name: tool.name,
    description: tool.description,
    parameters: convertJsonSchemaToTypeBox(tool.parameters, {
      toolName: tool.name,
    }),
  }))
  const systemPrompt = workspace.system.length
    ? workspace.system.join('\n\n')
    : undefined

  workspace.beginRun()
  const reconciled = reconcileFiles({}, workspace.snapshotFiles())
  let known = reconciled.known
  const messages: EvalMessage[] = [
    {
      role: 'user',
      content: reconciled.reminder
        ? `${reconciled.reminder}\n\n${options.user}`
        : options.user,
      timestamp: Date.now(),
    },
  ]
  let reply = ''

  for (let call = 0; call < MAX_MODEL_CALLS; call++) {
    let final: Extract<EvalMessage, { role: 'assistant' }> | undefined
    let failure: string | undefined
    try {
      for await (const event of model.stream({
        messages,
        systemPrompt,
        tools,
        sessionId: options.sessionId,
      })) {
        if (event.type === 'done')
          final = (event as { message: typeof final }).message
        if (event.type === 'error') {
          const error = (
            event as { error: typeof final & { errorMessage?: string } }
          ).error
          final = error
          failure = error?.errorMessage ?? 'Model stream failed'
        }
      }
    } catch (error) {
      failure = (error as Error).message
    }
    if (final?.usage) {
      usage.calls += 1
      usage.input += final.usage.input ?? 0
      usage.output += final.usage.output ?? 0
      usage.cacheRead += final.usage.cacheRead ?? 0
      usage.cacheWrite += final.usage.cacheWrite ?? 0
    }
    if (failure || !final) {
      return {
        status: 'failed',
        error: failure ?? 'Model stream ended without a reply',
        usage,
        calls,
        reply,
      }
    }
    messages.push(final)
    const text = final.content
      .filter(
        (block): block is { type: 'text'; text: string } =>
          (block as { type?: string }).type === 'text',
      )
      .map((block) => block.text)
      .join('')
    if (text) reply = text
    const toolCalls = final.content.filter(isToolCall)
    if (!toolCalls.length) return { status: 'complete', usage, calls, reply }

    for (const toolCall of toolCalls) {
      const tool = toolMap.get(toolCall.name)
      let content: string
      let isError: boolean
      if (!tool) {
        content = `Tool "${toolCall.name}" is not available.`
        isError = true
      } else {
        try {
          const result = await tool.execute(toolCall.arguments ?? {})
          content = result.ok ? result.content : JSON.stringify(result.error)
          isError = !result.ok
        } catch (error) {
          content = JSON.stringify({
            error: 'tool_failed',
            message: (error as Error).message,
          })
          isError = true
        }
        known = recordFiles(known, workspace.touchedFiles(toolCall.name))
      }
      calls.push({
        name: toolCall.name,
        arguments: toolCall.arguments ?? {},
        isError,
        content,
      })
      messages.push({
        role: 'toolResult',
        toolCallId: toolCall.id,
        toolName: toolCall.name,
        content: [{ type: 'text', text: content }],
        isError,
        timestamp: Date.now(),
      })
    }
  }
  return {
    status: 'failed',
    error: 'Too many model calls in one turn',
    usage,
    calls,
    reply,
  }
}

/** Characters of fixed text one request carries: the joined system prompt plus every tool definition. */
export function fixedTextChars(
  workspace: Pick<EvalWorkspace, 'system' | 'tools'>,
) {
  const system = workspace.system.join('\n\n').length
  const tools = workspace.tools.reduce(
    (sum, tool) =>
      sum +
      JSON.stringify({
        name: tool.name,
        description: tool.description,
        parameters: tool.parameters,
      }).length,
    0,
  )
  return { system, tools, total: system + tools }
}
