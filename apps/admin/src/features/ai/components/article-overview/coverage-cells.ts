import { canonicalizeLanguageTag, isKnownLanguageTag } from '@mx-space/ai'

import type {
  ActiveGeneration,
  AiOverviewCapability,
  ArticleCoverage,
} from '~/api/ai-overview'
import { AI_OVERVIEW_CAPABILITIES } from '~/api/ai-overview'

export type CellState =
  'addable' | 'failed' | 'gap' | 'has' | 'na' | 'pending' | 'source'

/**
 * A task with no languages covers the whole capability — the server could not
 * name them because the request left the target list to config.
 */
function coversCell(
  task: ActiveGeneration,
  capability: AiOverviewCapability,
  lang: string,
): boolean {
  return (
    task.capability === capability &&
    (task.langs.length === 0 || task.langs.includes(lang))
  )
}

export function isTaskLive(task: ActiveGeneration): boolean {
  return task.status === 'pending' || task.status === 'running'
}

export function isGenerationPending(
  activeTasks: ActiveGeneration[],
  capability: AiOverviewCapability,
  lang: string,
): boolean {
  return activeTasks.some(
    (task) => isTaskLive(task) && coversCell(task, capability, lang),
  )
}

export function findGenerationFailure(
  activeTasks: ActiveGeneration[],
  capability: AiOverviewCapability,
  lang: string,
): ActiveGeneration | undefined {
  return activeTasks.find(
    (task) => !isTaskLive(task) && coversCell(task, capability, lang),
  )
}

export function coverageColumns(
  coverage: ArticleCoverage,
  extra: string[] = [],
): string[] {
  const langs = new Set<string>()
  for (const capability of AI_OVERVIEW_CAPABILITIES) {
    for (const lang of coverage[capability].langs) langs.add(lang)
    for (const lang of coverage[capability].expected) langs.add(lang)
  }
  if (coverage.sourceLang) langs.add(coverage.sourceLang)
  for (const lang of extra) langs.add(lang)
  return [...langs].sort()
}

export function normaliseLangInput(raw: string): string | null {
  return isKnownLanguageTag(raw) ? canonicalizeLanguageTag(raw)! : null
}

export function resolveCell(
  coverage: ArticleCoverage,
  capability: AiOverviewCapability,
  lang: string,
  activeTasks: ActiveGeneration[] = [],
): CellState {
  if (capability === 'translation' && lang === coverage.sourceLang) {
    return 'source'
  }
  const cell = coverage[capability]
  if (!cell.applicable) return 'na'
  if (cell.langs.includes(lang)) return 'has'
  // A running task outranks the gap glyph: leaving the `+` up invites a second
  // click that queues the same work twice.
  if (isGenerationPending(activeTasks, capability, lang)) return 'pending'
  if (findGenerationFailure(activeTasks, capability, lang)) return 'failed'
  // `expected` only says which languages the config asks for; anything the
  // capability supports can still be generated on demand, so an unexpected
  // language stays clickable rather than dimming into "not applicable".
  if (cell.expected.includes(lang)) return 'gap'
  return 'addable'
}

export function isCellActionable(state: CellState): boolean {
  return (
    state === 'has' ||
    state === 'gap' ||
    state === 'addable' ||
    state === 'failed'
  )
}

export function capabilityDotState(
  coverage: ArticleCoverage,
  capability: AiOverviewCapability,
): 'full' | 'none' | 'partial' {
  const cell = coverage[capability]
  if (!cell.applicable || !cell.expected.length) {
    return cell.langs.length ? 'full' : 'none'
  }
  const have = new Set(cell.langs)
  const covered = cell.expected.filter((lang) => have.has(lang)).length
  if (covered === 0) return 'none'
  return covered === cell.expected.length ? 'full' : 'partial'
}

export function collectGaps(
  coverage: ArticleCoverage,
  activeTasks: ActiveGeneration[],
): {
  count: number
  groups: { capability: AiOverviewCapability; langs: string[] }[]
} {
  const groups = AI_OVERVIEW_CAPABILITIES.map((capability) => ({
    capability,
    langs: coverage[capability].expected.filter(
      (lang) => resolveCell(coverage, capability, lang, activeTasks) === 'gap',
    ),
  })).filter((group) => group.langs.length > 0)
  return {
    count: groups.reduce((sum, group) => sum + group.langs.length, 0),
    groups,
  }
}
