import { describe, expect, it } from 'vitest'

import { SnippetType } from '~/models/snippet'

import { isSnippetFormDirty } from './snippet-dirty'
import { normalizeSnippet } from './snippets'

const base = normalizeSnippet({
  name: 'hello',
  path: 'hello',
  raw: '{"a":1}',
  type: SnippetType.JSON,
} as never)

describe('isSnippetFormDirty', () => {
  it('is clean when the form equals its baseline', () => {
    expect(isSnippetFormDirty(base, { ...base })).toBe(false)
  })

  it('is dirty when the source changes', () => {
    expect(isSnippetFormDirty(base, { ...base, raw: '{"a":2}' })).toBe(true)
  })

  it('is dirty when a meta field changes', () => {
    expect(isSnippetFormDirty(base, { ...base, enable: !base.enable })).toBe(
      true,
    )
  })
})
