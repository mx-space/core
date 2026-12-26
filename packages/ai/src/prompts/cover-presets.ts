import type { TSchema } from 'typebox'
import { Type } from 'typebox'

import COVER_INK_FIELD_SYSTEM from './cover-ink-field.system.md?raw'
import COVER_INK_FIELD_FALLBACK from './cover-ink-field-fallback.partial.md?raw'
import COVER_INK_FIELD_HARD_CONSTRAINTS from './cover-ink-field-hard-constraints.partial.md?raw'
import COVER_LIGHT_STUDY_SYSTEM from './cover-light-study.system.md?raw'
import COVER_LIGHT_STUDY_FALLBACK from './cover-light-study-fallback.partial.md?raw'
import COVER_LIGHT_STUDY_HARD_CONSTRAINTS from './cover-light-study-hard-constraints.partial.md?raw'
import COVER_MIST_HORIZON_SYSTEM from './cover-mist-horizon.system.md?raw'
import COVER_MIST_HORIZON_FALLBACK from './cover-mist-horizon-fallback.partial.md?raw'
import COVER_MIST_HORIZON_HARD_CONSTRAINTS from './cover-mist-horizon-hard-constraints.partial.md?raw'
import COVER_OG_CANVAS_CONTRACT_PARTIAL from './cover-og-canvas-contract.partial.md?raw'
import COVER_PAPER_RELIEF_SYSTEM from './cover-paper-relief.system.md?raw'
import COVER_PAPER_RELIEF_FALLBACK from './cover-paper-relief-fallback.partial.md?raw'
import COVER_PAPER_RELIEF_HARD_CONSTRAINTS from './cover-paper-relief-hard-constraints.partial.md?raw'
import COVER_SIGNAL_GEOMETRY_SYSTEM from './cover-signal-geometry.system.md?raw'
import COVER_SIGNAL_GEOMETRY_FALLBACK from './cover-signal-geometry-fallback.partial.md?raw'
import COVER_SIGNAL_GEOMETRY_HARD_CONSTRAINTS from './cover-signal-geometry-hard-constraints.partial.md?raw'
import { renderPromptTemplate } from './render'

export interface CoverStylePreset {
  id: string
  label: string
  defaultAspectRatio: string
  compileSystemPrompt: string
  hardConstraints: string
  fallbackPrompt: string
  /** Recipe axes of this preset; `format` and `text` are added for every preset. */
  recipeFields: Record<string, TSchema>
}

// Every cover doubles as the Yohaku OG card background, so every preset shares
// the same safe zones: quiet lower field, subject in the upper right.
export const COVER_OG_CANVAS_CONTRACT = COVER_OG_CANVAS_CONTRACT_PARTIAL

const COVER_ASPECT_RATIO = '16:9'

const oneOf = (...values: string[]) =>
  Type.Union(values.map((value) => Type.Literal(value)))

const POLARITY = oneOf('light', 'dark')

const definePreset = (
  preset: Omit<
    CoverStylePreset,
    'defaultAspectRatio' | 'compileSystemPrompt' | 'fallbackPrompt'
  > & { system: string; fallback: string },
): CoverStylePreset => {
  const { system, fallback, ...rest } = preset
  const vars = { ASPECT_RATIO: COVER_ASPECT_RATIO }
  return {
    ...rest,
    defaultAspectRatio: COVER_ASPECT_RATIO,
    compileSystemPrompt: renderPromptTemplate(system, vars),
    fallbackPrompt: renderPromptTemplate(fallback, vars),
  }
}

// Signal Geometry preset adapted from CaliCastle/skills, MIT
export const SIGNAL_GEOMETRY_PRESET = definePreset({
  id: 'signal-geometry',
  label: 'Signal Geometry',
  system: COVER_SIGNAL_GEOMETRY_SYSTEM,
  hardConstraints: COVER_SIGNAL_GEOMETRY_HARD_CONSTRAINTS,
  fallback: COVER_SIGNAL_GEOMETRY_FALLBACK,
  recipeFields: {
    polarity: POLARITY,
    family: oneOf('orbital', 'flow', 'signal', 'topology', 'layered'),
    transformation: Type.String({
      description:
        'One concise active verb naming what moves, changes, or relates',
    }),
    geometry: oneOf(
      'radial',
      'bilateral',
      'directional',
      'paired',
      'distributed',
      'vertically staged',
    ),
    scaffold: oneOf('open field', 'faint grid', 'framed region', 'baseline'),
    anchor: oneOf(
      'off-white endpoint',
      'central node',
      'contrast line',
      'structural void',
      'none',
    ),
    accent: oneOf('none', 'coral', 'orange-red', 'cobalt'),
  },
})

export const INK_FIELD_PRESET = definePreset({
  id: 'ink-field',
  label: 'Ink Field',
  system: COVER_INK_FIELD_SYSTEM,
  hardConstraints: COVER_INK_FIELD_HARD_CONSTRAINTS,
  fallback: COVER_INK_FIELD_FALLBACK,
  recipeFields: {
    polarity: Type.Literal('light'),
    gesture: oneOf(
      'dry-brush stroke',
      'wet wash',
      'dotted sequence',
      'ring',
      'branching line',
      'layered washes',
    ),
    wetness: oneOf('wet', 'dry', 'mixed'),
    density: oneOf('pale', 'medium', 'saturated'),
    accent: oneOf('none', 'plum', 'apricot'),
  },
})

export const LIGHT_STUDY_PRESET = definePreset({
  id: 'light-study',
  label: 'Light Study',
  system: COVER_LIGHT_STUDY_SYSTEM,
  hardConstraints: COVER_LIGHT_STUDY_HARD_CONSTRAINTS,
  fallback: COVER_LIGHT_STUDY_FALLBACK,
  recipeFields: {
    polarity: POLARITY,
    source: oneOf(
      'blinds',
      'window frame',
      'foliage',
      'refraction',
      'single beam',
      'diffuse glow',
    ),
    time: oneOf('morning', 'afternoon', 'dusk', 'night'),
    temperature: oneOf('warm', 'neutral', 'cool'),
    edge: oneOf('sharp', 'soft'),
  },
})

export const PAPER_RELIEF_PRESET = definePreset({
  id: 'paper-relief',
  label: 'Paper Relief',
  system: COVER_PAPER_RELIEF_SYSTEM,
  hardConstraints: COVER_PAPER_RELIEF_HARD_CONSTRAINTS,
  fallback: COVER_PAPER_RELIEF_FALLBACK,
  recipeFields: {
    polarity: POLARITY,
    construction: oneOf(
      'stacked strips',
      'split disc',
      'cut-out frame',
      'layered contours',
      'peeled layers',
      'scattered pieces',
    ),
    layers: oneOf('single', 'few', 'many'),
    accent: oneOf('none', 'apricot', 'plum'),
  },
})

export const MIST_HORIZON_PRESET = definePreset({
  id: 'mist-horizon',
  label: 'Mist Horizon',
  system: COVER_MIST_HORIZON_SYSTEM,
  hardConstraints: COVER_MIST_HORIZON_HARD_CONSTRAINTS,
  fallback: COVER_MIST_HORIZON_FALLBACK,
  recipeFields: {
    polarity: POLARITY,
    motif: oneOf(
      'receding posts',
      'islet',
      'inverted reflection',
      'light break',
      'half-lit sky',
      'open horizon',
    ),
    time: oneOf('dawn', 'day', 'after rain', 'dusk', 'night'),
    tint: oneOf('none', 'apricot', 'cool'),
  },
})

export const COVER_STYLE_PRESETS: Record<string, CoverStylePreset> =
  Object.fromEntries(
    [
      SIGNAL_GEOMETRY_PRESET,
      INK_FIELD_PRESET,
      LIGHT_STUDY_PRESET,
      PAPER_RELIEF_PRESET,
      MIST_HORIZON_PRESET,
    ].map((preset) => [preset.id, preset]),
  )

export const buildCoverCompileSystem = (preset: CoverStylePreset) =>
  [
    preset.compileSystemPrompt.trimEnd(),
    COVER_OG_CANVAS_CONTRACT.trim(),
    preset.hardConstraints.trim(),
  ].join('\n\n')

export const buildCoverPrompt = (article: { title: string; summary: string }) =>
  `<<<TITLE
${article.title}
TITLE

<<<SUMMARY
${article.summary}
SUMMARY`

const buildCoverRecipeSchema = (preset: CoverStylePreset) =>
  Type.Object(
    {
      format: Type.Literal(preset.defaultAspectRatio),
      ...preset.recipeFields,
      text: Type.Literal('none'),
    },
    { additionalProperties: false },
  )

export const buildCoverCompileSchema = (preset: CoverStylePreset) =>
  Type.Object(
    {
      recipe: buildCoverRecipeSchema(preset),
      prompt: Type.String({
        description: `The compiled four-paragraph ${preset.label} image-generation prompt, in English`,
      }),
    },
    { additionalProperties: false },
  )
