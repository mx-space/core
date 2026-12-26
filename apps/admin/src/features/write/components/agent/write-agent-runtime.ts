import type { AgentStore } from '@haklex/rich-agent-core'
import type { AgentFileSnapshot } from '@mx-space/ai'
import type { WsClient } from '@mx-space/ws-client'

import type { AgentRuntime } from '~/vendor/rich-editor/types'

import { createAgentWireClient } from './agent-wire-client'
import { createServerAgentRunner } from './server-agent-runner'
import type { SelectedAgentModel } from './types'

/** What the runtime needs from the agent's workspace: the files it reports and the tool that touches them. */
export interface WriteAgentWorkspace {
  /** Tools whose results carry the workspace's touched files: repl, and poll when it delivers a script. */
  toolNames: readonly string[]
  snapshotFiles: () => AgentFileSnapshot[]
  touchedFiles: () => AgentFileSnapshot[]
}

export type AgentFunctionCall = (
  name: string,
  args: unknown[],
) => Promise<unknown>

export interface WriteAgentRuntimeOptions {
  getConversationId: () => string | null
  onConversation: (conversationId: string) => void
  onReviewBatch?: (batchId: string, toolCallId: string) => void
  getSocket: () => WsClient | null
  model: SelectedAgentModel
  sessionId: string
  store: AgentStore
  workspace: WriteAgentWorkspace
  socketUnavailableMessage: string
  connectionLostMessage: string
  /** Called right before a client tool runs, with its tool call id. */
  onToolStart?: (call: { toolCallId: string; name: string }) => void
  /** Receives the active run's server function call when a run starts, and null when it ends. */
  bindFunctions?: (call: AgentFunctionCall | null) => void
}

export function createWriteAgentRuntime(
  options: WriteAgentRuntimeOptions,
): AgentRuntime {
  let active: ReturnType<typeof createServerAgentRunner> | null = null
  const wire = createAgentWireClient()
  let watched: { socket: WsClient; dispose: () => void } | null = null

  const watch = (socket: WsClient) => {
    if (watched?.socket === socket) return
    watched?.dispose()
    wire.reset()
    watched = {
      dispose: socket.on('$state', (state: string) => {
        if (state !== 'open') wire.reset()
      }),
      socket,
    }
  }

  return {
    steer: async (userInput, attachments) =>
      active
        ? active.steer(
            userInput,
            [
              ...options.workspace.snapshotFiles(),
              ...(attachments?.files ?? []),
            ],
            attachments?.images,
          )
        : false,
    run: async ({
      attachments,
      onOperationsChanged,
      signal,
      systemMessages,
      tools,
      userInput,
    }) => {
      const socket = options.getSocket()
      if (!socket || socket.state !== 'open') {
        throw new Error(options.socketUnavailableMessage)
      }
      watch(socket)
      const runner = createServerAgentRunner({
        connectionLostMessage: options.connectionLostMessage,
        collectFiles: (name) =>
          options.workspace.toolNames.includes(name)
            ? options.workspace.touchedFiles()
            : [],
        onConversation: options.onConversation,
        onToolStart: options.onToolStart,
        onOperationsChanged: (operations, toolCallId) => {
          const before = new Set(
            options.store.getState().reviewState?.batches.map((b) => b.id),
          )
          onOperationsChanged(operations, toolCallId)
          for (const batch of options.store.getState().reviewState?.batches ??
            []) {
            if (!before.has(batch.id)) {
              options.onReviewBatch?.(batch.id, toolCallId)
            }
          }
        },
        socket,
        store: options.store,
        tools,
        wire,
      })
      active = runner
      options.bindFunctions?.(runner.callFunction)
      const done = await runner
        .run(
          {
            conversationId: options.getConversationId(),
            files: [
              ...options.workspace.snapshotFiles(),
              ...(attachments?.files ?? []),
            ],
            images: attachments?.images,
            model: options.model.modelId,
            providerId: options.model.providerId,
            sessionId: options.sessionId,
            system: systemMessages,
            user: userInput,
          },
          signal,
        )
        .finally(() => {
          if (active === runner) active = null
          options.bindFunctions?.(null)
        })
      if (done.status === 'failed') {
        throw new Error(done.error ?? 'Agent run failed')
      }
    },
  }
}
