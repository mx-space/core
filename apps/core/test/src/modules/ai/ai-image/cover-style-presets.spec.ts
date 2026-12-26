import {
  AI_PROMPTS,
  COVER_OG_CANVAS_CONTRACT,
  COVER_STYLE_PRESETS,
} from '@mx-space/ai/prompts'
import { Value } from 'typebox/value'
import { describe, expect, it } from 'vitest'

const SAMPLE_RECIPES: Record<string, Record<string, string>> = {
  'signal-geometry': {
    format: '16:9',
    polarity: 'light',
    family: 'orbital',
    transformation: 'converging',
    geometry: 'radial',
    scaffold: 'open field',
    anchor: 'central node',
    accent: 'none',
    text: 'none',
  },
  'ink-field': {
    format: '16:9',
    polarity: 'light',
    gesture: 'dry-brush stroke',
    wetness: 'dry',
    density: 'saturated',
    accent: 'plum',
    text: 'none',
  },
  'light-study': {
    format: '16:9',
    polarity: 'dark',
    source: 'window frame',
    time: 'night',
    temperature: 'cool',
    edge: 'soft',
    text: 'none',
  },
  'paper-relief': {
    format: '16:9',
    polarity: 'light',
    construction: 'stacked strips',
    layers: 'few',
    accent: 'none',
    text: 'none',
  },
  'mist-horizon': {
    format: '16:9',
    polarity: 'light',
    motif: 'receding posts',
    time: 'after rain',
    tint: 'apricot',
    text: 'none',
  },
}

const compile = (id: string) =>
  AI_PROMPTS.cover.compile(COVER_STYLE_PRESETS[id], {
    title: 'title',
    summary: 'summary',
  })

describe('cover style presets', () => {
  it('registers every chosen direction', () => {
    expect(Object.keys(COVER_STYLE_PRESETS).sort()).toEqual(
      Object.keys(SAMPLE_RECIPES).sort(),
    )
  })

  for (const id of Object.keys(SAMPLE_RECIPES)) {
    describe(id, () => {
      const preset = COVER_STYLE_PRESETS[id]

      it('compiles with the shared OG canvas contract before its hard constraints', () => {
        const { systemPrompt } = compile(id)
        const contractAt = systemPrompt.indexOf(COVER_OG_CANVAS_CONTRACT.trim())
        const hardAt = systemPrompt.indexOf(preset.hardConstraints.trim())
        expect(contractAt).toBeGreaterThan(0)
        expect(hardAt).toBeGreaterThan(contractAt)
        expect(systemPrompt).not.toContain('{{')
      })

      it('accepts its own recipe and rejects another preset recipe', () => {
        const { schema } = compile(id)
        const own = { recipe: SAMPLE_RECIPES[id], prompt: 'p' }
        expect(Value.Check(schema, own)).toBe(true)
        const otherId = id === 'ink-field' ? 'signal-geometry' : 'ink-field'
        const other = { recipe: SAMPLE_RECIPES[otherId], prompt: 'p' }
        expect(Value.Check(schema, other)).toBe(false)
        expect(
          Value.Check(schema, {
            recipe: { ...SAMPLE_RECIPES[id], text: 'title' },
            prompt: 'p',
          }),
        ).toBe(false)
      })

      it('describes the prompt field with its own label', () => {
        const { schema } = compile(id) as {
          schema: { properties: { prompt: { description: string } } }
        }
        expect(schema.properties.prompt.description).toContain(preset.label)
      })

      it('has a fallback prompt that obeys the OG canvas contract', () => {
        const { fallbackPrompt, hardConstraints } = preset
        expect(fallbackPrompt.length).toBeGreaterThan(0)
        expect(fallbackPrompt).not.toContain(hardConstraints)
        expect(fallbackPrompt).not.toContain('{{')
        expect(fallbackPrompt).not.toMatch(/\p{Script=Han}/u)
        expect(fallbackPrompt).toMatch(/upper[- ]right/i)
        expect(fallbackPrompt).toMatch(/lower (60%|three-fifths)/i)
      })
    })
  }

  it('keeps ink field light-only', () => {
    const { schema } = compile('ink-field')
    expect(
      Value.Check(schema, {
        recipe: { ...SAMPLE_RECIPES['ink-field'], polarity: 'dark' },
        prompt: 'p',
      }),
    ).toBe(false)
  })
})
