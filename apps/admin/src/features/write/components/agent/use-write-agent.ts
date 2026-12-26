import type { AgentStore, AgentToolConfig } from '@haklex/rich-agent-core'
import {
  $captureSelection,
  projectAgentDiffNodesToFactualState,
} from '@haklex/rich-ext-ai-agent'
import { useQuery } from '@tanstack/react-query'
import type { LexicalEditor } from 'lexical'
import { useEffect, useMemo, useRef, useState } from 'react'
import { toast } from 'sonner'

import type { ProviderModelsResponse } from '~/api/ai'
import { getModels } from '~/api/ai'
import { agentCommitMessage } from '~/features/write/crdt/agent-commit-message'
import type {
  AgentIdentity,
  AgentTurn,
} from '~/features/write/crdt/crdt-draft-session'
import type { AgentSessionMeta } from '~/hooks/use-agent-session-manager'
import { useAgentSessionManager } from '~/hooks/use-agent-session-manager'
import { useLocalStorageState } from '~/hooks/use-local-storage-state'
import { useI18n } from '~/i18n'
import { adminQueryKeys } from '~/query/keys'
import { getAdminSocket } from '~/socket/SocketBridge'
import { bundledAgentSkills } from '~/vendor/rich-editor/agent-skills/bundled'
import type {
  AgentLoopHandle,
  AgentRuntime,
  AgentUserAttachments,
} from '~/vendor/rich-editor/types'
import {
  createCodeModeAgent,
  POLL_TOOL,
  REPL_TOOL,
} from '~/vendor/rich-editor/utils/code-mode'
import { createWorkerCodeHost } from '~/vendor/rich-editor/utils/code-mode/sandbox/worker-host'
import {
  buildProposedState,
  buildReviewXml,
  buildSelectionXml,
} from '~/vendor/rich-editor/utils/document-code'
import { buildImageFunctions } from '~/vendor/rich-editor/utils/image-tools'
import type { MetaFieldsSchema } from '~/vendor/rich-editor/utils/meta-tools'

import { createManagedAgentStore } from './agent-store'
import {
  type ComposerAttachment,
  toAgentAttachments,
  toBubbleAttachments,
} from './composer-attachments'
import type { SelectedAgentModel, UserChatBubble } from './types'
import {
  createScriptProgressStore,
  type ScriptProgressStore,
} from './script-progress-store'
import { useWriteEmbeds } from './use-write-embeds'
import { resolveAgentVendor } from '../collab/agent-vendor'
import {
  type AgentFunctionCall,
  createWriteAgentRuntime,
} from './write-agent-runtime'

export interface WriteAgentController {
  addEmbedFile: (url: string, name: string) => Promise<string>
  store: AgentStore
  agentRuntime: AgentRuntime | null
  onAgentLoopReady: (loop: AgentLoopHandle | null) => void
  onEditorReady: (editor: LexicalEditor | null) => void
  agentReady: boolean
  providerGroups: ProviderModelsResponse[]
  isLoadingModels: boolean
  selectedModel: SelectedAgentModel | null
  selectModel: (model: SelectedAgentModel | null) => void
  sessions: AgentSessionMeta[]
  activeSessionId: string | null
  isLoadingSessions: boolean
  isHydrating: boolean
  loadSessionsError: boolean
  createSession: () => void
  deleteSession: (id: string) => void
  renameSession: (id: string, title: string) => void
  switchSession: (id: string) => void
  retryLoadSessions: () => void
  sendMessage: (message: string, attachments?: ComposerAttachment[]) => void
  abort: () => void
  acceptBatch: (batchId: string) => void
  rejectBatch: (batchId: string) => void
  reapplyBatch: (batchId: string) => void
  /** repl and poll: the only tools the model gets. */
  agentTools: AgentToolConfig[]
  /** What running repl scripts are doing, for the trace. */
  scriptProgress: ScriptProgressStore
}

export interface WriteAgentMetaOptions {
  schema: MetaFieldsSchema
  getFields: () => Record<string, unknown>
  setFields: (updates: Record<string, unknown>) => Promise<void> | void
}

export interface WriteAgentImageOptions {
  refId?: string
  getDraftId?: () => string | undefined
}

function isSelectedAgentModelAvailable(
  model: SelectedAgentModel | null,
  providerGroups: ProviderModelsResponse[],
) {
  if (!model) return false
  const provider = providerGroups.find(
    (group) => group.providerId === model.providerId,
  )

  return Boolean(provider?.models.some((item) => item.id === model.modelId))
}

function agentIdentityOf(
  model: SelectedAgentModel | null,
  providerGroups: ProviderModelsResponse[],
): AgentIdentity | undefined {
  if (!model) return undefined
  const provider = providerGroups.find(
    (group) => group.providerId === model.providerId,
  )
  const name = provider?.models.find((item) => item.id === model.modelId)?.name
  const vendor = resolveAgentVendor({
    modelId: model.modelId,
    providerName: provider?.providerName ?? '',
    providerType: model.providerType,
  })
  return { label: name || model.modelId, ...(vendor && { vendor }) }
}

function deriveDocumentSessionId(
  documentKind: 'note' | 'page' | 'post',
  documentId: string | undefined,
): string | undefined {
  if (!documentId) return undefined
  return `${documentKind}:${documentId}`
}

export interface AgentDocument {
  active: boolean
  startAgentTurn: (
    message: string,
    identity?: AgentIdentity,
  ) => AgentTurn | null
}

export function useWriteAgent(opts: {
  agentVisible: boolean
  document?: AgentDocument
  documentId?: string
  documentKind: 'note' | 'page' | 'post'
  draftId?: string
  ensureDocument?: () => Promise<boolean>
  /** Meta form fields the agent may read and write; absent when the form has none. */
  meta?: WriteAgentMetaOptions
  /** Present when image generation is enabled. */
  image?: WriteAgentImageOptions
}): WriteAgentController {
  const { t } = useI18n()

  const storeRef = useRef<AgentStore | null>(null)
  if (!storeRef.current) storeRef.current = createManagedAgentStore()
  const store = storeRef.current

  const [selectedModel, selectModel] =
    useLocalStorageState<SelectedAgentModel | null>(
      'agent-chat:selected-model',
      null,
    )

  const modelsQuery = useQuery({
    enabled: opts.agentVisible,
    queryFn: getModels,
    queryKey: adminQueryKeys.ai.models('write-agent'),
  })
  const providerGroups = modelsQuery.data ?? []

  const documentSessionId = deriveDocumentSessionId(
    opts.documentKind,
    opts.documentId,
  )
  const [generatedProviderSessionId] = useState(() => crypto.randomUUID())
  const providerSessionId = documentSessionId ?? generatedProviderSessionId

  useEffect(() => {
    if (!providerGroups.length) return
    if (isSelectedAgentModelAvailable(selectedModel, providerGroups)) return

    const firstProvider = providerGroups.find(
      (group) => group.models.length > 0,
    )
    const firstModel = firstProvider?.models[0]
    if (!firstProvider || !firstModel) {
      selectModel(null)
      return
    }

    selectModel({
      modelId: firstModel.id,
      providerId: firstProvider.providerId,
      providerType: firstProvider.providerType,
    })
  }, [providerGroups, selectedModel, selectModel])

  const agentLoopRef = useRef<AgentLoopHandle | null>(null)
  const documentRef = useRef(opts.document)
  documentRef.current = opts.document
  const ensureDocumentRef = useRef(opts.ensureDocument)
  ensureDocumentRef.current = opts.ensureDocument
  const turnRef = useRef<AgentTurn | null>(null)
  const lexicalEditorRef = useRef<LexicalEditor | null>(null)
  const { embeds, registerDynamics } = useWriteEmbeds({
    draftId: opts.draftId,
    lexicalEditorRef,
  })
  const metaRef = useRef(opts.meta)
  metaRef.current = opts.meta
  const imageRef = useRef(opts.image)
  imageRef.current = opts.image
  const functionCallRef = useRef<AgentFunctionCall | null>(null)
  const [scriptProgress] = useState(createScriptProgressStore)
  const replCallRef = useRef<string | undefined>(undefined)
  const metaSchema = opts.meta?.schema
  const imageEnabled = Boolean(opts.image)
  const imageRefId = opts.image?.refId
  const codeAgent = useMemo(
    () =>
      createCodeModeAgent({
        skills: bundledAgentSkills,
        host: () => createWorkerCodeHost(),
        onProgress: scriptProgress.apply,
        currentCallId: () => replCallRef.current,
        forward: (name, args) =>
          functionCallRef.current
            ? functionCallRef.current(name, args)
            : Promise.reject(new Error('No agent run is active.')),
        meta: metaSchema
          ? {
              schema: metaSchema,
              getFields: () => metaRef.current?.getFields() ?? {},
              setFields: (updates) => metaRef.current?.setFields(updates),
            }
          : undefined,
        image: imageEnabled
          ? (saveToWorkspace) =>
              buildImageFunctions({
                refId: imageRefId,
                getDraftId: () => imageRef.current?.getDraftId?.(),
                saveToWorkspace,
              })
          : undefined,
        workspace: {
          applyDocument: (target, focusBlockId) => {
            if (!turnRef.current) throw new Error('No agent turn is open')
            turnRef.current.apply(target, focusBlockId)
            registerDynamics(target.root)
          },
          ownsWrites: () => turnRef.current !== null,
          onSeed: () => turnRef.current?.markView(),
          getBaseState: () => {
            const editor = lexicalEditorRef.current
            if (!editor) return null
            return projectAgentDiffNodesToFactualState(
              editor.getEditorState().toJSON(),
            )
          },
          getEditorState: () => {
            const editor = lexicalEditorRef.current
            if (!editor) return null
            return buildProposedState(
              projectAgentDiffNodesToFactualState(
                editor.getEditorState().toJSON(),
              ),
              store.getState().reviewState,
            )
          },
          getReviewXml: () =>
            buildReviewXml(store.getState().reviewState, embeds.viewNode),
          embeds,
          getSelectionXml: () => {
            const editor = lexicalEditorRef.current
            if (!editor) return ''
            const { liveSelection, pinnedSelection } = store.getState()
            const selection =
              pinnedSelection ??
              liveSelection ??
              editor.getEditorState().read(() => $captureSelection())
            return buildSelectionXml(
              embeds.toView(
                projectAgentDiffNodesToFactualState(
                  editor.getEditorState().toJSON(),
                ),
                { remember: false },
              ).state,
              selection,
            )
          },
        },
      }),
    [store, metaSchema, imageEnabled, imageRefId],
  )
  useEffect(() => () => codeAgent.dispose(), [codeAgent])
  const [agentReady, setAgentReady] = useState(false)
  const activeRunRef = useRef<Promise<void> | null>(null)

  const onAgentLoopReady = (loop: AgentLoopHandle | null) => {
    agentLoopRef.current = loop
    setAgentReady(Boolean(loop))
  }

  const onEditorReady = (editor: LexicalEditor | null) => {
    lexicalEditorRef.current = editor
  }

  useEffect(
    () => () => {
      agentLoopRef.current = null
      lexicalEditorRef.current = null
      setAgentReady(false)
    },
    [],
  )

  const abort = () => {
    agentLoopRef.current?.abort()
    store.getState().setStatus('idle')
  }

  const describeToolCall = (name: string, params: Record<string, unknown>) => {
    const tool = codeAgent.tools.find((candidate) => candidate.name === name)
    try {
      return tool?.describeCall?.(params) ?? describeFirstParam(params)
    } catch {
      return describeFirstParam(params)
    }
  }

  const sessionManager = useAgentSessionManager({
    abort,
    describeToolCall,
    sessionId: documentSessionId,
    store,
  })
  const sessionManagerRef = useRef(sessionManager)
  sessionManagerRef.current = sessionManager

  const agentRuntime = useMemo<AgentRuntime | null>(() => {
    if (!selectedModel) return null
    return createWriteAgentRuntime({
      getConversationId: () =>
        sessionManagerRef.current.getActiveConversationId(),
      onConversation: (id) => sessionManagerRef.current.adoptConversation(id),
      onReviewBatch: (batchId, toolCallId) =>
        sessionManagerRef.current.recordAnchor(batchId, toolCallId),
      getSocket: getAdminSocket,
      model: selectedModel,
      sessionId: providerSessionId,
      connectionLostMessage: t('write.agent.connectionLost'),
      socketUnavailableMessage: t('write.agent.socketUnavailable'),
      bindFunctions: (call) => {
        functionCallRef.current = call
      },
      onToolStart: (call) => {
        if (call.name === REPL_TOOL) replCallRef.current = call.toolCallId
      },
      store,
      workspace: {
        toolNames: [REPL_TOOL, POLL_TOOL],
        snapshotFiles: codeAgent.workspace.snapshotFiles,
        touchedFiles: codeAgent.workspace.touchedFiles,
      },
    })
  }, [codeAgent, providerSessionId, selectedModel, store, t])

  const sendMessage = (
    message: string,
    attachments: ComposerAttachment[] = [],
  ) => {
    const trimmed = message.trim()
    if (!trimmed) return
    if (!selectedModel || !agentRuntime) {
      toast.error(t('write.agent.selectModelFirst'))
      return
    }
    const ensureDocument = ensureDocumentRef.current
    if (ensureDocument && !documentRef.current?.active) {
      void ensureDocument().then((ready) => {
        if (ready && documentRef.current?.active)
          sendMessage(message, attachments)
      })
      return
    }
    if (!agentLoopRef.current) {
      toast.error(t('write.agent.notReady'))
      return
    }

    const loop = agentLoopRef.current
    const pinnedSelection = store.getState().pinnedSelection
    const bubbleAttachments = toBubbleAttachments(attachments)
    const userBubble: UserChatBubble = {
      content: trimmed,
      type: 'user',
      ...(pinnedSelection ? { selection: pinnedSelection } : {}),
      ...(bubbleAttachments.length ? { attachments: bubbleAttachments } : {}),
    }
    store.getState().addBubble(userBubble)

    const payload = toAgentAttachments(attachments)
    const running = activeRunRef.current
    if (running) {
      void loop.steer(trimmed, payload).then((steered) => {
        if (!steered) void running.then(() => startRun(loop, trimmed, payload))
      })
      return
    }
    startRun(loop, trimmed, payload)
  }

  const startRun = (
    loop: AgentLoopHandle,
    message: string,
    attachments?: AgentUserAttachments,
  ) => {
    codeAgent.beginRun()
    const shared = documentRef.current
    const turn = shared?.active
      ? shared.startAgentTurn(
          agentCommitMessage(message),
          agentIdentityOf(selectedModel, providerGroups),
        )
      : null
    turnRef.current = turn
    const promise = loop.run(message, attachments).then(
      () => sessionManagerRef.current.onRunFinished(),
      (error: unknown) => {
        if ((error as Error)?.name === 'AbortError') return
        const detail = error instanceof Error ? error.message : String(error)
        store.getState().addBubble({ message: detail, type: 'error' })
        store.getState().setStatus('idle')
      },
    )
    activeRunRef.current = promise
    void promise.then(() => {
      codeAgent.endRun()
      if (activeRunRef.current === promise) activeRunRef.current = null
      if (turn) {
        turn.end()
        if (turnRef.current === turn) turnRef.current = null
      }
    })
  }

  const reapplyBatch = (batchId: string) => {
    const batch = store
      .getState()
      .reviewState?.batches.find((item) => item.id === batchId)
    const editor = lexicalEditorRef.current
    if (!batch || !editor) return

    const run = async () => {
      const { applyAgentReviewBatch } =
        await import('~/vendor/rich-editor/utils/apply-agent-review-batch')
      const summary = applyAgentReviewBatch(editor, batch)

      if (summary.success === 0 && summary.total > 0) {
        toast.error(
          t('write.agent.toast.applyAllFailed', {
            conflict: summary.conflict,
            error: summary.error,
          }),
        )
        return
      }

      if (summary.error || summary.conflict) {
        toast.warning(
          t('write.agent.toast.applyPartial', {
            conflict: summary.conflict,
            error: summary.error,
            success: summary.success,
          }),
        )
        return
      }

      toast.success(t('write.agent.toast.suggestionReapplied'))
    }

    void run().catch((error: unknown) => {
      toast.error(
        error instanceof Error
          ? error.message
          : t('write.agent.toast.applyFailed'),
      )
    })
  }

  // Accept must go through the store only: DiffReviewOverlayPlugin already
  // owns the inline AgentDiff nodes and materializes them on batch
  // resolution. Applying ops to the document here as well double-applies
  // (or conflicts, since pending blocks are replaced by diff decorators).
  const acceptBatch = (batchId: string) => {
    const batch = store
      .getState()
      .reviewState?.batches.find((item) => item.id === batchId)
    store.getState().acceptReviewBatch(batchId)
    if (batch) registerDynamics(batch.entries.map((entry) => entry.op))
    toast.success(t('write.agent.toast.suggestionApplied'))
  }

  const rejectBatch = (batchId: string) => {
    store.getState().rejectReviewBatch(batchId)
  }

  return {
    abort,
    acceptBatch,
    addEmbedFile: codeAgent.workspace.addEmbedFile,
    activeSessionId: sessionManager.activeSessionId,
    agentReady,
    createSession: sessionManager.createSession,
    deleteSession: sessionManager.deleteSession,
    isHydrating: sessionManager.isHydrating,
    isLoadingModels: modelsQuery.isLoading,
    isLoadingSessions: sessionManager.isLoading,
    loadSessionsError: sessionManager.loadError,
    onAgentLoopReady,
    onEditorReady,
    agentRuntime,
    agentTools: codeAgent.tools,
    scriptProgress,
    providerGroups,
    reapplyBatch,
    rejectBatch,
    renameSession: sessionManager.renameSession,
    retryLoadSessions: sessionManager.loadSessions,
    selectModel,
    selectedModel,
    sendMessage,
    sessions: sessionManager.sessions,
    store,
    switchSession: sessionManager.switchSession,
  }
}

function describeFirstParam(params: Record<string, unknown>) {
  const first = Object.values(params)[0]
  return first === undefined ? undefined : String(first).slice(0, 40)
}
