import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

import { describe, expect, it } from 'vitest'

const css = readFileSync(
  resolve(process.cwd(), 'src/styles/tokens.css'),
  'utf8',
)

function colorTokensIn(selector: string) {
  const start = css.indexOf(`${selector} {`)
  if (start < 0) throw new Error(`missing block ${selector}`)
  const body = css.slice(start, css.indexOf('}', start))
  return new Set(body.match(/--color-[\w-]+(?=:)/g) ?? [])
}

const STATUS_TOKENS = [
  '--color-success',
  '--color-success-soft',
  '--color-warning',
  '--color-warning-soft',
  '--color-danger',
  '--color-danger-soft',
  '--color-info',
  '--color-info-soft',
]

describe('tokens.css', () => {
  it.each(['@theme', '.dark', '.auth-light'])(
    '%s defines every status token',
    (selector) => {
      const tokens = colorTokensIn(selector)
      expect(STATUS_TOKENS.filter((name) => !tokens.has(name))).toEqual([])
    },
  )

  it('light, dark and auth-light define the same color tokens', () => {
    const theme = [...colorTokensIn('@theme')].sort()
    expect([...colorTokensIn('.dark')].sort()).toEqual(theme)
    expect([...colorTokensIn('.auth-light')].sort()).toEqual(theme)
  })
})
