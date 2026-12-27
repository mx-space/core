import { describe, expect, it } from 'vitest'

import { filterRecentModels, hasReleaseDates } from './model-release'

const DAY = 86_400
const now = Date.UTC(2026, 11, 27) // 2026-12-27
const nowSeconds = now / 1000

const models = [
  { id: 'fresh', releasedAt: nowSeconds - 10 * DAY },
  { id: 'edge', releasedAt: nowSeconds - 90 * DAY },
  { id: 'stale', releasedAt: nowSeconds - 91 * DAY },
  { id: 'undated' },
]

describe('filterRecentModels', () => {
  it('keeps models released in the last 90 days and models without a date', () => {
    expect(filterRecentModels(models, { now }).map((m) => m.id)).toEqual([
      'fresh',
      'edge',
      'undated',
    ])
  })

  it('keeps the selected model even when it is older', () => {
    expect(
      filterRecentModels(models, { now, keepId: 'stale' }).map((m) => m.id),
    ).toEqual(['fresh', 'edge', 'stale', 'undated'])
  })
})

describe('hasReleaseDates', () => {
  it('is false when no model carries a release date', () => {
    expect(hasReleaseDates([{ id: 'a' }, { id: 'b' }])).toBe(false)
    expect(hasReleaseDates(models)).toBe(true)
  })
})
