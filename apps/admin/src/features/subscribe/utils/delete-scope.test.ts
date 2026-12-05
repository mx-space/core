import { describe, expect, it } from 'vitest'

import { buildUnsubscribeRequest } from './delete-scope'

describe('buildUnsubscribeRequest', () => {
  it('scopes a select-all delete to the active search', () => {
    expect(
      buildUnsubscribeRequest({
        allMatching: true,
        emails: [],
        search: ' gmail ',
      }),
    ).toEqual({ all: true, search: 'gmail' })
  })

  it('deletes everyone only when select-all has no search', () => {
    expect(
      buildUnsubscribeRequest({ allMatching: true, emails: [], search: '  ' }),
    ).toEqual({ all: true })
  })

  it('deletes only the checked emails otherwise', () => {
    expect(
      buildUnsubscribeRequest({
        allMatching: false,
        emails: ['a@x.com'],
        search: 'gmail',
      }),
    ).toEqual({ emails: ['a@x.com'] })
  })

  it('returns null when nothing is selected', () => {
    expect(
      buildUnsubscribeRequest({ allMatching: false, emails: [], search: '' }),
    ).toBeNull()
  })
})
