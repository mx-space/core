import { describe, expect, it } from 'vitest'

import { buildSelectAllScope } from './batch-scope'

describe('buildSelectAllScope', () => {
  it('carries the tab, author, source and search of the visible list', () => {
    expect(
      buildSelectAllScope({
        author: 'reader@example.com',
        refId: 'post-1',
        refType: 'post',
        search: 'hello',
        tab: 'awaiting',
      }),
    ).toEqual({
      all: true,
      author: 'reader@example.com',
      refId: 'post-1',
      refType: 'post',
      search: 'hello',
      tab: 'awaiting',
    })
  })

  it('omits filters that are not set', () => {
    expect(buildSelectAllScope({ tab: 'all' })).toEqual({
      all: true,
      tab: 'all',
    })
  })
})
