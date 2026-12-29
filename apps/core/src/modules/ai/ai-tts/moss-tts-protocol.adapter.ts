import { resolveTtsBaseUrl } from './tts-base-url'
import type {
  ITtsProtocolAdapter,
  TtsProtocolAdapterConfig,
  TtsProtocolRequest,
} from './tts-protocol.types'
import { TtsProtocolHttpError } from './tts-protocol.types'

/**
 * MOSS （模思智能） speech synthesis.
 *
 * OpenAI-compatible in shape (`POST /v1/audio/speech`, Bearer key), but the
 * voice is selected with a required `voice_id` from the MOSS voice library
 * (`GET /v1/audio/voices`) instead of OpenAI's preset `voice` names, and the
 * language is locked with an English full name (`Chinese`, `Japanese`, ...)
 * via the `moss-language` strategy. There is no `speed`/`response_format`
 * knob; the response is MP3.
 *
 * Docs: https://platform.moss.cn/docs/models/moss-tts-2.0-pro-preview
 */
export class MossTtsProtocolAdapter implements ITtsProtocolAdapter {
  private readonly baseUrl: string

  constructor(private readonly config: TtsProtocolAdapterConfig) {
    this.baseUrl = resolveTtsBaseUrl(config.provider, config.endpoint)
  }

  async generateSpeech({
    input,
    languageControl,
    options,
  }: TtsProtocolRequest): Promise<{ buffer: Buffer; mimeType: string }> {
    const response = await fetch(`${this.baseUrl}/audio/speech`, {
      method: 'POST',
      headers: {
        authorization: `Bearer ${this.config.apiKey}`,
        'content-type': 'application/json',
      },
      body: JSON.stringify({
        model: this.config.model,
        input,
        voice_id: options.voice,
        ...languageControl?.requestParams,
        ...options.providerParams,
      }),
      signal: options.signal,
    })

    if (!response.ok) {
      throw new TtsProtocolHttpError(response.status, await safeText(response))
    }

    const mimeType = response.headers.get('content-type') ?? ''
    if (!mimeType.startsWith('audio/')) {
      throw new TtsProtocolHttpError(response.status, await safeText(response))
    }

    return { buffer: Buffer.from(await response.arrayBuffer()), mimeType }
  }
}

async function safeText(response: Response): Promise<string> {
  try {
    return await response.text()
  } catch {
    return ''
  }
}
