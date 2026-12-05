import { readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join, relative } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const PALETTE =
  'neutral|gray|zinc|slate|stone|red|amber|yellow|green|emerald|blue|sky|orange|rose|violet|purple|pink|indigo|teal|cyan|lime|fuchsia'
const UTILITY =
  'text|bg|border|ring|fill|stroke|from|to|via|outline|divide|placeholder|decoration|shadow|caret'
const RAW_COLOR = new RegExp(
  `(?<![\\w-])(?:${UTILITY})(?:-[xytrblse])?-(?:${PALETTE})-\\d{2,3}\\b`,
  'g',
)
const ARBITRARY_FONT = /(?<![\w-])text-\[\d+(?:\.\d+)?(?:px|rem)\]/g

export type Counts = Record<string, number>

export function countViolations(source: string) {
  return (
    (source.match(RAW_COLOR)?.length ?? 0) +
    (source.match(ARBITRARY_FONT)?.length ?? 0)
  )
}

function listSources(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name)
    if (entry.isDirectory()) return listSources(path)
    return /\.tsx?$/.test(entry.name) && !/\.test\.tsx?$/.test(entry.name)
      ? [path]
      : []
  })
}

export function scan(root: string): Counts {
  const counts: Counts = {}
  for (const path of listSources(join(root, 'src'))) {
    if (path.includes(`${join(root, 'src', 'vendor')}/`)) continue
    const count = countViolations(readFileSync(path, 'utf8'))
    if (count > 0) counts[relative(root, path)] = count
  }
  return counts
}

export function compare(counts: Counts, baseline: Counts) {
  return Object.entries(counts)
    .filter(([file, count]) => count > (baseline[file] ?? 0))
    .map(([file, count]) => ({ allowed: baseline[file] ?? 0, count, file }))
    .sort((a, b) => a.file.localeCompare(b.file))
}

export function run(options: {
  baselinePath: string
  root: string
  update?: boolean
}) {
  const counts = scan(options.root)
  if (options.update) {
    writeFileSync(options.baselinePath, `${JSON.stringify(counts, null, 2)}\n`)
    return { exitCode: 0, violations: [] }
  }
  const baseline = JSON.parse(
    readFileSync(options.baselinePath, 'utf8'),
  ) as Counts
  const violations = compare(counts, baseline)
  return { exitCode: violations.length ? 1 : 0, violations }
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  const root = join(dirname(fileURLToPath(import.meta.url)), '..')
  const result = run({
    baselinePath: join(root, 'scripts/raw-colors-baseline.json'),
    root,
    update: process.argv.includes('--update'),
  })
  for (const v of result.violations) {
    console.error(
      `${v.file}: ${v.count} raw color or arbitrary font classes (baseline ${v.allowed}). Use semantic tokens.`,
    )
  }
  process.exitCode = result.exitCode
}
