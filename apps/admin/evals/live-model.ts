import { type AIProviderType, createModelRuntime } from '@mx-space/ai/runtime'

import type { EvalModel } from './harness'

/** The model under test, from the environment: DeepSeek's Anthropic-compatible endpoint by default. */
export function liveModel(
  env: Record<string, string | undefined> = process.env,
): EvalModel {
  const apiKey = env.EVAL_API_KEY ?? env.DEEPSEEK_API_KEY
  if (!apiKey)
    throw new Error(
      'Set EVAL_API_KEY (or DEEPSEEK_API_KEY) to run the live eval',
    )
  const model = env.EVAL_MODEL ?? 'deepseek-flash'
  const runtime = createModelRuntime(
    {
      id: 'eval',
      name: 'eval',
      type: (env.EVAL_PROVIDER_TYPE ?? 'anthropic') as AIProviderType,
      apiKey,
      endpoint: env.EVAL_BASE_URL ?? 'https://api.deepseek.com/anthropic',
      appendV1: env.EVAL_APPEND_V1 === '1',
      defaultModel: model,
      enabled: true,
    },
    model,
  )
  if (!runtime.streamMessage)
    throw new Error('runtime does not stream messages')
  return {
    name: model,
    stream: (request) =>
      runtime.streamMessage!({
        messages: request.messages as never,
        systemPrompt: request.systemPrompt,
        tools: request.tools as never,
        sessionId: request.sessionId,
      }) as AsyncIterable<never>,
  }
}
