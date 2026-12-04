import { describe, expect, it } from 'vitest'

import { toggleOrderedValue } from './ordered-multi-select'

describe('toggleOrderedValue', () => {
  it('appends newly checked values to the end', () => {
    expect(toggleOrderedValue(['resend'], 'cloudflare', true)).toEqual([
      'resend',
      'cloudflare',
    ])
  })

  it('removes unchecked values and keeps the rest in order', () => {
    expect(
      toggleOrderedValue(['smtp', 'resend', 'cloudflare'], 'resend', false),
    ).toEqual(['smtp', 'cloudflare'])
  })

  it('does not duplicate an already checked value', () => {
    expect(toggleOrderedValue(['smtp'], 'smtp', true)).toEqual(['smtp'])
  })
})
