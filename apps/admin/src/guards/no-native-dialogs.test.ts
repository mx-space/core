import { readdirSync, readFileSync } from 'node:fs'
import { join, relative, resolve } from 'node:path'

import { describe, expect, it } from 'vitest'

const SRC = resolve(process.cwd(), 'src')

function sourceFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name)
    if (entry.isDirectory()) return sourceFiles(path)
    if (!/\.tsx?$/.test(entry.name)) return []
    if (/\.(test|spec)\.tsx?$/.test(entry.name)) return []
    return [path]
  })
}

function findings(pattern: RegExp) {
  return sourceFiles(SRC).flatMap((path) =>
    readFileSync(path, 'utf8')
      .split('\n')
      .flatMap((line, index) =>
        pattern.test(line) ? [`${relative(SRC, path)}:${index + 1}`] : [],
      ),
  )
}

describe('confirmation tiers guard', () => {
  it('uses no native confirm, prompt or alert dialogs', () => {
    expect(findings(/\b(window|globalThis)\.(confirm|prompt|alert)\(/)).toEqual(
      [],
    )
  })

  it('uses no click-twice confirmation buttons', () => {
    expect(findings(/\bset\w*Confirming\w*\(true\)/)).toEqual([])
  })
})
