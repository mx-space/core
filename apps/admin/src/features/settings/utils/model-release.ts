import { atomWithStorage } from 'jotai/utils'

export const RECENT_RELEASE_WINDOW_DAYS = 90

const WINDOW_SECONDS = RECENT_RELEASE_WINDOW_DAYS * 86_400

interface ReleasedModel {
  id: string
  /** Unix seconds */
  releasedAt?: number
}

/** Shared by every model picker, so toggling one applies to all. */
export const recentModelsOnlyAtom = atomWithStorage<boolean>(
  'ai-models:recent-only',
  false,
  undefined,
  { getOnInit: true },
)

export function hasReleaseDates(models: readonly ReleasedModel[]): boolean {
  return models.some((model) => typeof model.releasedAt === 'number')
}

/**
 * Models without a release date stay, since there is no way to tell their
 * age; the selected model stays so the current value never disappears.
 */
export function filterRecentModels<T extends ReleasedModel>(
  models: readonly T[],
  options: { keepId?: string; now?: number } = {},
): T[] {
  const cutoff = (options.now ?? Date.now()) / 1000 - WINDOW_SECONDS
  return models.filter(
    (model) =>
      model.id === options.keepId ||
      typeof model.releasedAt !== 'number' ||
      model.releasedAt >= cutoff,
  )
}
