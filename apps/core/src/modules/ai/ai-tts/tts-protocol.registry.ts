import { ProtocolAdapterRegistry } from '@mx-space/ai/runtime'

import { AIProviderType } from '../ai.types'
import { MossTtsProtocolAdapter } from './moss-tts-protocol.adapter'
import { OpenAiCompatibleTtsProtocolAdapter } from './openai-compatible-tts-protocol.adapter'
import type {
  ITtsProtocolAdapter,
  TtsProtocolAdapterConfig,
} from './tts-protocol.types'
import { VertexTtsProtocolAdapter } from './vertex-tts-protocol.adapter'

export function createTtsProtocolAdapterRegistry(): ProtocolAdapterRegistry<
  TtsProtocolAdapterConfig,
  ITtsProtocolAdapter
> {
  return new ProtocolAdapterRegistry<
    TtsProtocolAdapterConfig,
    ITtsProtocolAdapter
  >()
    .register({
      id: 'vertex-gemini-tts',
      matches: (config) =>
        config.providerType === AIProviderType.GoogleVertex &&
        /(?:^|\/)gemini-.*tts(?:-|$)/.test(config.model.toLowerCase()),
      create: (config) => new VertexTtsProtocolAdapter(config),
    })
    .register({
      id: 'moss-speech',
      matches: (config) => isMossConfig(config),
      create: (config) => new MossTtsProtocolAdapter(config),
    })
    .register({
      id: 'openai-compatible-speech',
      // MOSS providers are configured as openai-compatible, so exclude them
      // here to keep resolution unambiguous.
      matches: (config) =>
        !isMossConfig(config) &&
        (config.providerType === undefined ||
          config.providerType === AIProviderType.Generic ||
          config.providerType === AIProviderType.OpenAICompatible),
      create: (config) => new OpenAiCompatibleTtsProtocolAdapter(config),
    })
}

export const defaultTtsProtocolAdapterRegistry =
  createTtsProtocolAdapterRegistry()

function isMossConfig(config: TtsProtocolAdapterConfig): boolean {
  return (
    config.provider === 'moss' ||
    config.model.toLowerCase().startsWith('moss-tts') ||
    isMossEndpoint(config.endpoint)
  )
}

function isMossEndpoint(endpoint?: string): boolean {
  if (!endpoint) return false
  try {
    return new URL(endpoint).hostname.toLowerCase() === 'api.moss.cn'
  } catch {
    return false
  }
}
