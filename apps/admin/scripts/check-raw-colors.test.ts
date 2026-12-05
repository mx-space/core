import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { countViolations, run } from './check-raw-colors'

let root: string
let baselinePath: string

function source(name: string, body: string) {
  writeFileSync(join(root, 'src', name), body)
}

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'raw-colors-'))
  mkdirSync(join(root, 'src'))
  baselinePath = join(root, 'baseline.json')
})

afterEach(() => rmSync(root, { force: true, recursive: true }))

describe('countViolations', () => {
  it('counts raw palette classes and arbitrary font sizes, not tokens', () => {
    expect(
      countViolations(
        'text-neutral-500 dark:bg-red-500/10 border-t-amber-300 text-[11px] text-fg bg-accent-soft border-danger',
      ),
    ).toBe(4)
  })
})

describe('run', () => {
  it('passes when counts stay at the baseline', () => {
    source('a.tsx', '<p className="text-neutral-500" />')
    writeFileSync(baselinePath, JSON.stringify({ 'src/a.tsx': 1 }))
    expect(run({ baselinePath, root }).exitCode).toBe(0)
  })

  it('fails when a file grows past its baseline or a new file adds one', () => {
    source('a.tsx', '<p className="text-neutral-500 bg-red-50" />')
    source('b.tsx', '<p className="text-[13px]" />')
    writeFileSync(baselinePath, JSON.stringify({ 'src/a.tsx': 1 }))
    const result = run({ baselinePath, root })
    expect(result.exitCode).toBe(1)
    expect(result.violations.map((v) => v.file)).toEqual([
      'src/a.tsx',
      'src/b.tsx',
    ])
  })

  it('passes when counts drop below the baseline', () => {
    source('a.tsx', '<p className="text-fg" />')
    writeFileSync(baselinePath, JSON.stringify({ 'src/a.tsx': 3 }))
    expect(run({ baselinePath, root }).exitCode).toBe(0)
  })
})
