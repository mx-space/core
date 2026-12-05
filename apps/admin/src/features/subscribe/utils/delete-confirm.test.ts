import { describe, expect, it } from 'vitest'

import type { TranslationKey, TranslationValues } from '~/i18n/types'

import { buildDeleteConfirm } from './delete-confirm'

const t = (key: TranslationKey, values?: TranslationValues) =>
  values ? `${key}${JSON.stringify(values)}` : key

describe('buildDeleteConfirm', () => {
  it('requires typing to confirm when every subscriber is deleted', () => {
    const options = buildDeleteConfirm(t, {
      allMatching: true,
      count: 120,
      overallTotal: 120,
      search: '',
    })
    expect(options.requireText).toBe('delete-all')
    expect(options.destructive).toBe(true)
  })

  it('needs no typing for a search-scoped or hand-picked delete', () => {
    expect(
      buildDeleteConfirm(t, {
        allMatching: true,
        count: 3,
        overallTotal: 120,
        search: 'gmail',
      }).requireText,
    ).toBeUndefined()
    expect(
      buildDeleteConfirm(t, {
        allMatching: false,
        count: 2,
        overallTotal: 120,
        search: '',
      }).requireText,
    ).toBeUndefined()
  })

  it('requires typing when hand-picked rows cover every subscriber', () => {
    expect(
      buildDeleteConfirm(t, {
        allMatching: false,
        count: 4,
        overallTotal: 4,
        search: '',
      }).requireText,
    ).toBe('delete-all')
  })

  it('states how many subscribers are left untouched', () => {
    const options = buildDeleteConfirm(t, {
      allMatching: true,
      count: 3,
      overallTotal: 10,
      search: 'gmail',
    })
    expect(String(options.description)).toContain(
      'subscribe.confirm.remaining{"count":7}',
    )
  })
})
