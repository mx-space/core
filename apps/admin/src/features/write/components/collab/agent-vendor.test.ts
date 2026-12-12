import { describe, expect, it } from 'vitest'

import { resolveAgentVendor } from './agent-vendor'

const relay = { providerName: 'Relay', providerType: 'openai-compatible' }

describe('resolveAgentVendor', () => {
  it.each([
    ['claude-opus-5-5', 'anthropic'],
    ['anthropic/claude-sonnet-5-5', 'anthropic'],
    ['gpt-5.2', 'openai'],
    ['openai/o4-mini', 'openai'],
    ['o3', 'openai'],
    ['gemini-3-pro-preview', 'google'],
    ['google/gemini-2.5-flash', 'google'],
    ['deepseek-chat', 'deepseek'],
    ['deepseek-ai/DeepSeek-V3', 'deepseek'],
    ['kimi-k2-turbo', 'moonshot'],
    ['moonshotai/Kimi-K2-Instruct', 'moonshot'],
    ['grok-4', 'xai'],
  ])('names the vendor of %s from the model id', (modelId, vendor) => {
    expect(resolveAgentVendor({ modelId, ...relay })).toBe(vendor)
  })

  it('falls back to the provider when the model id names no vendor', () => {
    expect(
      resolveAgentVendor({
        modelId: 'qwen3-max',
        providerName: 'OpenRouter',
        providerType: 'openai-compatible',
      }),
    ).toBe('openrouter')
    expect(
      resolveAgentVendor({
        modelId: 'Qwen/Qwen3-8B',
        providerName: 'SiliconFlow',
        providerType: 'openai-compatible',
      }),
    ).toBe('siliconflow')
    expect(
      resolveAgentVendor({
        modelId: 'qwen3-max',
        providerName: 'Cloud',
        providerType: 'lobehub',
      }),
    ).toBe('lobehub')
    expect(
      resolveAgentVendor({
        modelId: 'house-model',
        providerName: 'Mine',
        providerType: 'anthropic',
      }),
    ).toBe('anthropic')
  })

  it('returns null when nothing identifies the vendor', () => {
    expect(resolveAgentVendor({ modelId: 'qwen3-max', ...relay })).toBeNull()
  })
})
