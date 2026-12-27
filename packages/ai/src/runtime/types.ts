import type { Api, Message as PiMessage, Tool } from '@earendil-works/pi-ai'
import type { TSchema } from 'typebox'

import type { ModelPricing } from './model-pricing'
import type { AIProviderType } from './provider.types'

export interface RuntimeProviderInfo {
  api?: Api
  id: string
  type: AIProviderType
  model: string
}

export interface Message {
  role: 'system' | 'user' | 'assistant'
  content: string
}

export type ReasoningEffort = 'none' | 'low' | 'medium' | 'high'

export interface GenerateTextOptions {
  prompt?: string
  messages?: Message[]
  temperature?: number
  maxTokens?: number
  maxRetries?: number
  reasoningEffort?: ReasoningEffort
  signal?: AbortSignal
}

export interface GenerateTextStreamOptions extends GenerateTextOptions {}

export interface TextStreamChunk {
  text: string
}

export interface RuntimeUsage {
  promptTokens?: number
  completionTokens?: number
  inputTokens?: number
  outputTokens?: number
  cacheReadTokens?: number
  cacheWriteTokens?: number
  totalTokens?: number
  /** @deprecated prefer costBreakdown.total — kept for existing call sites */
  cost?: number
  costBreakdown?: {
    input?: number
    output?: number
    cacheRead?: number
    cacheWrite?: number
    total?: number
  } | null
}

export interface GenerateTextResult {
  text: string
  usage?: RuntimeUsage
}

export interface GenerateStructuredOptions<T extends TSchema> extends Omit<
  GenerateTextOptions,
  'prompt'
> {
  prompt: string
  systemPrompt?: string
  schema: T
  /**
   * When true (default) the adapter validates the model's tool call output
   * against the TypeBox schema before returning. Pass false to skip validation
   * when the caller post-processes the raw output before validating itself
   * (e.g. base-translation-strategy normalises chunks before schema.parse).
   */
  validate?: boolean
}

export interface GenerateStructuredResult<T> {
  output: T
  usage?: RuntimeUsage
}

export interface StructuredStreamChunk<T> {
  partial: Partial<T>
  delta?: string
  done?: boolean
  final?: T
  usage?: RuntimeUsage
}

export interface StreamMessageOptions extends Omit<
  GenerateTextOptions,
  'prompt' | 'messages'
> {
  /**
   * Accepts either the thin runtime `Message` shape (text-only sys/user/asst)
   * or full pi `Message[]` (UserMessage / AssistantMessage / ToolResultMessage)
   * for multi-turn tool-call conversations. The adapter detects per-element.
   */
  messages: (Message | PiMessage)[]
  /** Stable provider-affinity key for a conversation or agent workflow. */
  sessionId?: string
  systemPrompt?: string
  tools?: Tool[]
  /**
   * Provider-native tool definitions appended verbatim to the request
   * payload's `tools` array (e.g. OpenRouter `openrouter:web_search`).
   */
  providerTools?: Record<string, unknown>[]
  /** Receives every raw provider stream chunk before pi-ai parses it. */
  onProviderStreamEvent?: (chunk: unknown) => void
}

export interface ModelInfo {
  id: string
  name: string
  /** Unix seconds; the upstream `released` date, else its `created` (listing) date. */
  releasedAt?: number
  pricing?: ModelPricing
  supportedVoices?: string[]
}

export interface RuntimeConfig {
  /** Receives terminal usage for each provider request, including structured retries. */
  onUsage?: (usage: RuntimeUsage | undefined) => void
  apiKey: string
  endpoint?: string
  /** Google Cloud project used by the native Vertex AI transport. */
  projectId?: string
  modelListUrl?: string
  appendV1?: boolean
  model: string
  providerType: AIProviderType
  providerId: string
  /** Default provider-affinity key for calls made through this runtime. */
  sessionId?: string
}
