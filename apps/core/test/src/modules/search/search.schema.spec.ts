import { describe, expect, it } from 'vitest'

import { SearchSchema } from '~/modules/search/search.schema'

describe('SearchSchema', () => {
  it.each([
    ['100', 20],
    ['21', 20],
    ['20', 20],
    ['5', 5],
  ])('caps size=%s at %i', (size, expected) => {
    expect(SearchSchema.parse({ keyword: 'x', size }).size).toBe(expected)
  })

  it('keeps the default page size', () => {
    expect(SearchSchema.parse({ keyword: 'x' }).size).toBe(10)
  })
})
