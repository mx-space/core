import { describe, expect, it } from 'vitest'

import { existingLangsOverwritten } from './confirm-overwrite'

describe('existingLangsOverwritten', () => {
  it('reports nothing for a first-time generation', () => {
    expect(
      existingLangsOverwritten({
        existingLangs: [],
        force: true,
        requestedLangs: ['en-US'],
      }),
    ).toEqual([])
  })

  it('reports nothing when the task is not forced', () => {
    expect(
      existingLangsOverwritten({
        existingLangs: ['en-US'],
        force: false,
        requestedLangs: ['en-US'],
      }),
    ).toEqual([])
  })

  it('reports the existing languages a forced run replaces', () => {
    expect(
      existingLangsOverwritten({
        existingLangs: ['en-US', 'ja'],
        force: true,
        requestedLangs: ['en', 'zh-TW'],
      }),
    ).toEqual(['en-US'])
  })

  it('treats a forced run without languages as replacing every result', () => {
    expect(
      existingLangsOverwritten({
        existingLangs: ['en-US', 'ja'],
        force: true,
        requestedLangs: [],
      }),
    ).toEqual(['en-US', 'ja'])
  })
})
