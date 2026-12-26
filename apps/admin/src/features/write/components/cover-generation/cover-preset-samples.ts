import inkField from './samples/ink-field.webp'
import lightStudy from './samples/light-study.webp'
import mistHorizon from './samples/mist-horizon.webp'
import paperRelief from './samples/paper-relief.webp'
import signalGeometry from './samples/signal-geometry.webp'

import type { TranslationKey } from '~/i18n/types'

export interface CoverPresetSample {
  descriptionKey: TranslationKey
  image: string
  nameKey: TranslationKey
}

// Keyed by the server preset id. A preset the server adds later without an
// entry here still renders, as a name-only card.
export const COVER_PRESET_SAMPLES: Record<string, CoverPresetSample> = {
  'signal-geometry': {
    image: signalGeometry,
    nameKey: 'write.coverGeneration.preset.signalGeometry.name',
    descriptionKey: 'write.coverGeneration.preset.signalGeometry.description',
  },
  'ink-field': {
    image: inkField,
    nameKey: 'write.coverGeneration.preset.inkField.name',
    descriptionKey: 'write.coverGeneration.preset.inkField.description',
  },
  'light-study': {
    image: lightStudy,
    nameKey: 'write.coverGeneration.preset.lightStudy.name',
    descriptionKey: 'write.coverGeneration.preset.lightStudy.description',
  },
  'paper-relief': {
    image: paperRelief,
    nameKey: 'write.coverGeneration.preset.paperRelief.name',
    descriptionKey: 'write.coverGeneration.preset.paperRelief.description',
  },
  'mist-horizon': {
    image: mistHorizon,
    nameKey: 'write.coverGeneration.preset.mistHorizon.name',
    descriptionKey: 'write.coverGeneration.preset.mistHorizon.description',
  },
}
