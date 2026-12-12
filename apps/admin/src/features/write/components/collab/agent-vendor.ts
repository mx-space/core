export type AgentVendor =
  | 'anthropic'
  | 'deepseek'
  | 'google'
  | 'lobehub'
  | 'moonshot'
  | 'openai'
  | 'openrouter'
  | 'siliconflow'
  | 'xai'

const MODEL_PATTERNS: [RegExp, AgentVendor][] = [
  [/^(anthropic\/|claude)/, 'anthropic'],
  [/^(openai\/|gpt|chatgpt|o\d)/, 'openai'],
  [/^(google\/|gemini)/, 'google'],
  [/^(deepseek)/, 'deepseek'],
  [/^(moonshot|kimi)/, 'moonshot'],
  [/^(x-ai\/|xai\/|grok)/, 'xai'],
]

const PROVIDER_TYPES: Record<string, AgentVendor> = {
  anthropic: 'anthropic',
  'google-vertex': 'google',
  lobehub: 'lobehub',
}

const PROVIDER_NAMES: [RegExp, AgentVendor][] = [
  [/openrouter/, 'openrouter'],
  [/silicon/, 'siliconflow'],
  [/lobehub/, 'lobehub'],
  [/deepseek/, 'deepseek'],
  [/moonshot|kimi/, 'moonshot'],
  [/anthropic|claude/, 'anthropic'],
  [/openai/, 'openai'],
  [/gemini|google/, 'google'],
  [/xai|grok/, 'xai'],
]

const AGENT_VENDORS = new Set<string>([
  ...MODEL_PATTERNS.map(([, vendor]) => vendor),
  ...Object.values(PROVIDER_TYPES),
  ...PROVIDER_NAMES.map(([, vendor]) => vendor),
])

export const isAgentVendor = (value: unknown): value is AgentVendor =>
  typeof value === 'string' && AGENT_VENDORS.has(value)

export function resolveAgentVendor(model: {
  modelId: string
  providerName: string
  providerType: string
}): AgentVendor | null {
  const modelId = model.modelId.trim().toLowerCase()
  const byModel = MODEL_PATTERNS.find(([pattern]) => pattern.test(modelId))
  if (byModel) return byModel[1]
  const byType = PROVIDER_TYPES[model.providerType]
  if (byType) return byType
  const providerName = model.providerName.toLowerCase()
  return (
    PROVIDER_NAMES.find(([pattern]) => pattern.test(providerName))?.[1] ?? null
  )
}
