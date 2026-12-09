#!/usr/bin/env node
/**
 * Fast development runner for `@mx-space/core`.
 *
 * Uses a two-tier Vite 8 (Rolldown) build + direct Node.js execution:
 * 1. One-time vendor pre-bundle (`tmp/.dev-vendor/`), cached by lockfile +
 *    imported third-party specifier hash. Bundles all third-party runtime
 *    dependencies into shared ESM chunks so Node opens ~20 files instead of
 *    ~1,500 files from `node_modules/` on every restart, and handles CJS/ESM
 *    interop cleanly.
 * 2. Persistent app watch build (`tmp/.dev-dist/`) with an in-memory transform
 *    cache around `zod-compiler` and `unplugin-swc`. Only transforms app source
 *    (`src/**` and workspace `@mx-space/*` packages), yielding ~115ms
 *    incremental rebuilds and ~340ms child boots (~460ms save -> ready vs
 *    ~4.3s with `nodemon + vite-node`).
 *
 * Steady-state restarts skip re-running schema/app migrations unless a file
 * under `src/database/migrations` or `src/database/app-migrations` changes.
 */
import { spawn } from 'node:child_process'
import { createHash } from 'node:crypto'
import fs from 'node:fs'
import { builtinModules, createRequire } from 'node:module'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

import swc from 'unplugin-swc'
import { build } from 'vite'
import zodCompiler from 'zod-compiler/vite'

import { zodCompilerOptions } from '../zod-compiler.config.ts'

const coreDir = resolve(import.meta.dirname, '..')
const repoRoot = resolve(coreDir, '../..')
const outDir = resolve(coreDir, 'tmp/.dev-dist')
const vendorDir = resolve(coreDir, 'tmp/.dev-vendor')
const entryFile = resolve(outDir, 'dev.mjs')

const sharedAiDependencies = [
  '@earendil-works/pi-agent-core',
  '@earendil-works/pi-ai',
  '@haklex/rich-headless',
  '@innei/message-engine',
  'lexical',
  'typebox',
  'zod',
]

// Native addons or packages with runtime-only CJS/native hooks stay external.
const ALWAYS_EXTERNAL_PKGS = new Set(['sharp', 'ws', 'loro-crdt'])
const BUILTINS = new Set([
  ...builtinModules,
  ...builtinModules.map((m) => `node:${m}`),
])

// Split Node flags (e.g. --inspect) from application CLI flags (e.g. --port, --cluster).
const rawArgs = process.argv.slice(2)
const nodeFlags = []
const appArgs = []
let isDebug = false
let passthrough = false
for (const arg of rawArgs) {
  if (!passthrough && arg === '--') {
    passthrough = true
    continue
  }
  if (
    !passthrough &&
    (arg === '--inspect' ||
      arg.startsWith('--inspect=') ||
      arg === '--inspect-brk' ||
      arg.startsWith('--inspect-brk='))
  ) {
    isDebug = true
    nodeFlags.push(arg)
  } else {
    appArgs.push(arg)
  }
}
const enableSourcemap = isDebug || process.env.MX_DEV_SOURCEMAP === '1'
if (enableSourcemap) {
  nodeFlags.unshift('--enable-source-maps')
}

function getPackageName(specifier) {
  if (specifier.startsWith('@')) {
    const parts = specifier.split('/')
    return parts.length >= 2 ? `${parts[0]}/${parts[1]}` : specifier
  }
  return specifier.split('/')[0]
}

function walkTsFiles(dir, acc = []) {
  if (!fs.existsSync(dir)) return acc
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (
      entry.name === 'node_modules' ||
      entry.name === 'dist' ||
      entry.name === 'out' ||
      entry.name === 'tmp'
    ) {
      continue
    }
    const full = join(dir, entry.name)
    if (entry.isDirectory()) {
      walkTsFiles(full, acc)
    } else if (
      (entry.name.endsWith('.ts') || entry.name.endsWith('.mts')) &&
      !entry.name.endsWith('.d.ts') &&
      !entry.name.endsWith('.spec.ts') &&
      !entry.name.endsWith('.test.ts')
    ) {
      acc.push(full)
    }
  }
  return acc
}

function collectVendorSpecifiers() {
  const corePkg = JSON.parse(
    fs.readFileSync(resolve(coreDir, 'package.json'), 'utf8'),
  )
  const runtimeDeps = new Set(Object.keys(corePkg.dependencies ?? {}))

  // Scan core + workspace package sources for value imports (skip `import type`).
  const dirsToScan = [
    resolve(coreDir, 'src'),
    resolve(repoRoot, 'packages/ai/src'),
    resolve(repoRoot, 'packages/db-schema/src'),
    resolve(repoRoot, 'packages/editor/src'),
    resolve(repoRoot, 'packages/push-protocol/src'),
    resolve(repoRoot, 'packages/api-client/src'),
    resolve(repoRoot, 'packages/ws-client/src'),
  ]
  const files = []
  for (const d of dirsToScan) walkTsFiles(d, files)

  const importRe =
    /(?:^|\n)\s*(?:import|export)\s+(?!type\b)(?:[^'"]*?\s+from\s+)?['"]([^'"]+)['"]|import\s*\(\s*['"]([^'"]+)['"]\s*\)/g
  const specifiers = new Set()

  for (const file of files) {
    const code = fs.readFileSync(file, 'utf8')
    for (const match of code.matchAll(importRe)) {
      const spec = match[1] || match[2]
      if (
        !spec ||
        spec.startsWith('.') ||
        spec.startsWith('/') ||
        spec.startsWith('~') ||
        spec.includes('?') ||
        BUILTINS.has(spec)
      ) {
        continue
      }
      const pkg = getPackageName(spec)
      if (pkg.startsWith('@mx-space/') || ALWAYS_EXTERNAL_PKGS.has(pkg)) {
        continue
      }
      if (!runtimeDeps.has(pkg)) continue
      specifiers.add(spec)
    }
  }

  return [...specifiers].sort()
}

function safeEntryName(specifier) {
  return specifier.replaceAll(/[^a-zA-Z0-9_-]/g, '_')
}

const VALID_IDENT_RE = /^[A-Za-z_$][A-Za-z0-9_$]*$/
const RESERVED_WORDS = new Set([
  'default',
  '__esModule',
  'break',
  'case',
  'catch',
  'class',
  'const',
  'continue',
  'debugger',
  'delete',
  'do',
  'else',
  'enum',
  'export',
  'extends',
  'false',
  'finally',
  'for',
  'function',
  'if',
  'import',
  'in',
  'instanceof',
  'new',
  'null',
  'return',
  'super',
  'switch',
  'this',
  'throw',
  'true',
  'try',
  'typeof',
  'var',
  'void',
  'while',
  'with',
  'yield',
  'let',
  'static',
  'await',
  'implements',
  'interface',
  'package',
  'private',
  'protected',
  'public',
])
const SIDE_EFFECT_ONLY_SPECS = new Set([
  'dotenv-expand/config',
  'reflect-metadata',
])

function isCjsFile(filePath) {
  if (filePath.endsWith('.cjs')) return true
  if (filePath.endsWith('.mjs')) return false
  let dir = dirname(filePath)
  while (dir && dir !== dirname(dir)) {
    const pkgPath = join(dir, 'package.json')
    if (fs.existsSync(pkgPath)) {
      try {
        const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'))
        return pkg.type !== 'module'
      } catch {
        return true
      }
    }
    dir = dirname(dir)
  }
  return true
}

function buildVendorVirtualEntry(spec, coreRequire) {
  if (SIDE_EFFECT_ONLY_SPECS.has(spec)) {
    return `import ${JSON.stringify(spec)};\n`
  }

  let esmPath = null
  try {
    const resolvedUrl = import.meta.resolve(spec)
    if (resolvedUrl.startsWith('file://')) {
      esmPath = fileURLToPath(resolvedUrl)
    }
  } catch {
    // Fall back to CJS require resolution below.
  }

  // Only treat as CJS when the ESM-condition entry itself is CommonJS (e.g.
  // @nestjs/*, xss, pg, ioredis). Dual packages whose ESM entry is `.mjs` or
  // inside a `"type": "module"` package get pure ESM re-exports.
  if (!esmPath || isCjsFile(esmPath)) {
    try {
      const mod = coreRequire(spec)
      if (mod && (typeof mod === 'object' || typeof mod === 'function')) {
        const cjsKeys = Object.keys(mod).filter(
          (k) => VALID_IDENT_RE.test(k) && !RESERVED_WORDS.has(k),
        )
        const namedExports =
          cjsKeys.length > 0
            ? `export const { ${cjsKeys.join(', ')} } = __mod;\n`
            : ''
        return `import __mod from ${JSON.stringify(spec)};\nexport default __mod;\n${namedExports}`
      }
    } catch {
      // Fall through to ESM wrapper.
    }
  }

  return `import * as __ns from ${JSON.stringify(spec)};\nexport * from ${JSON.stringify(spec)};\nexport default __ns.default;\n`
}

async function ensureVendorBundle() {
  const specifiers = collectVendorSpecifiers()
  const hash = createHash('sha256')
  hash.update('v2\n')
  hash.update(fs.readFileSync(resolve(coreDir, 'package.json'), 'utf8'))
  const lockfile = resolve(repoRoot, 'pnpm-lock.yaml')
  if (fs.existsSync(lockfile)) {
    const st = fs.statSync(lockfile)
    hash.update(`${st.size}:${st.mtimeMs}\n`)
  }
  hash.update(specifiers.join('\n'))
  const digest = hash.digest('hex').slice(0, 16)

  const manifestPath = resolve(vendorDir, 'manifest.json')
  if (fs.existsSync(manifestPath)) {
    try {
      const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'))
      if (manifest.digest === digest && manifest.entries) {
        const allExist = Object.values(manifest.entries).every((f) =>
          fs.existsSync(resolve(vendorDir, f)),
        )
        if (allExist) {
          return manifest.entries
        }
      }
    } catch {
      // Rebuild on corrupt manifest.
    }
  }

  const t0 = performance.now()
  const coreRequire = createRequire(resolve(coreDir, 'package.json'))
  const input = {}
  const entries = {}
  const virtualContents = new Map()
  const usedNames = new Set()
  for (const spec of specifiers) {
    let name = safeEntryName(spec)
    let suffix = 1
    while (usedNames.has(name)) {
      name = `${safeEntryName(spec)}_${suffix++}`
    }
    usedNames.add(name)
    const virtualId = `\0vendor-entry:${name}`
    virtualContents.set(virtualId, buildVendorVirtualEntry(spec, coreRequire))
    input[name] = virtualId
    entries[spec] = `${name}.mjs`
  }

  await build({
    root: coreDir,
    configFile: false,
    logLevel: 'warn',
    resolve: {
      dedupe: sharedAiDependencies,
    },
    plugins: [
      {
        name: 'dev-vendor-virtual-entries',
        resolveId(id) {
          if (virtualContents.has(id)) return id
          return null
        },
        load(id) {
          return virtualContents.get(id) ?? null
        },
      },
    ],
    ssr: {
      noExternal: true,
      target: 'node',
    },
    build: {
      outDir: vendorDir,
      emptyOutDir: true,
      target: 'node22',
      sourcemap: false,
      minify: false,
      ssr: true,
      rolldownOptions: {
        input,
        output: {
          format: 'esm',
          entryFileNames: '[name].mjs',
          chunkFileNames: 'chunks/[name]-[hash].mjs',
        },
        external: [...ALWAYS_EXTERNAL_PKGS],
      },
    },
  })

  fs.writeFileSync(
    manifestPath,
    JSON.stringify({ digest, entries }, null, 2),
    'utf8',
  )
  console.log(
    `[dev] pre-bundled ${specifiers.length} vendor entries in ${Math.round(performance.now() - t0)}ms`,
  )
  return entries
}

function cachedTransformPlugin(plugin) {
  const cache = new Map()
  const origTransform = plugin.transform
  if (!origTransform) return plugin
  const handler =
    typeof origTransform === 'function' ? origTransform : origTransform.handler
  const wrapped = async function (code, id, ...rest) {
    const prev = cache.get(id)
    if (prev && prev.code === code) return prev.result
    const result = await handler.call(this, code, id, ...rest)
    cache.set(id, { code, result })
    return result
  }
  return {
    ...plugin,
    transform:
      typeof origTransform === 'function'
        ? wrapped
        : { ...origTransform, handler: wrapped },
  }
}

function vendorResolverPlugin(vendorEntries) {
  const resolvedUrls = new Map(
    Object.entries(vendorEntries).map(([spec, file]) => [
      spec,
      pathToFileURL(resolve(vendorDir, file)).href,
    ]),
  )
  return {
    name: 'dev-vendor-resolver',
    enforce: 'pre',
    resolveId(source) {
      const target = resolvedUrls.get(source)
      if (target) {
        return { id: target, external: true }
      }
      return null
    },
  }
}

let child = null
let shuttingDown = false
let migrationsPending = true
let restartQueue = Promise.resolve()

function killChild() {
  if (!child || child.exitCode !== null || child.signalCode !== null) {
    child = null
    return Promise.resolve()
  }
  const target = child
  child = null
  return new Promise((resolveExit) => {
    const timer = setTimeout(() => resolveExit(), 2000)
    timer.unref()
    target.once('exit', () => {
      clearTimeout(timer)
      resolveExit()
    })
    target.kill('SIGKILL')
  })
}

function scheduleRestart(buildDurationMs) {
  restartQueue = restartQueue.then(async () => {
    if (shuttingDown) return
    await killChild()
    if (shuttingDown) return

    const skipMigrations = !migrationsPending
    const env = {
      ...process.env,
      NODE_ENV: process.env.NODE_ENV || 'development',
      ...(skipMigrations ? { MX_SKIP_DEV_MIGRATIONS: '1' } : {}),
    }

    const modeTag = skipMigrations ? 'restart' : 'boot+migrate'
    console.log(
      `[dev] built in ${Math.round(buildDurationMs)}ms -> starting server (${modeTag})`,
    )

    const proc = spawn(
      process.execPath,
      [...nodeFlags, entryFile, ...appArgs],
      {
        cwd: coreDir,
        env,
        stdio: 'inherit',
      },
    )
    child = proc

    proc.once('exit', (code, signal) => {
      if (child === proc) {
        child = null
      }
      if (!shuttingDown && code !== 0 && signal !== 'SIGKILL') {
        if (!skipMigrations) {
          migrationsPending = true
        }
        console.error(
          `[dev] server exited (code=${code ?? 'null'}, signal=${signal ?? 'null'}); waiting for file changes...`,
        )
      }
    })

    if (!skipMigrations) {
      migrationsPending = false
    }
  })
}

const isMigrationFile = (id) =>
  id.includes('/src/database/migrations/') ||
  id.includes('/src/database/app-migrations/')

const vendorEntries = await ensureVendorBundle()
fs.rmSync(outDir, { recursive: true, force: true })

const watcher = await build({
  root: coreDir,
  configFile: false,
  logLevel: 'warn',
  esbuild: false,
  resolve: {
    dedupe: sharedAiDependencies,
    tsconfigPaths: true,
  },
  define: {
    __DEV__: 'true',
    __TEST__: 'false',
  },
  plugins: [
    vendorResolverPlugin(vendorEntries),
    cachedTransformPlugin(zodCompiler(zodCompilerOptions)),
    cachedTransformPlugin(swc.vite()),
  ],
  ssr: {
    noExternal: [/^@mx-space\//],
    target: 'node',
  },
  build: {
    outDir,
    emptyOutDir: false,
    target: 'node22',
    sourcemap: enableSourcemap,
    minify: false,
    ssr: true,
    watch: {
      exclude: [
        '**/node_modules/**',
        '**/out/**',
        '**/dist/**',
        '**/tmp/**',
        '**/*.spec.ts',
        '**/*.test.ts',
      ],
    },
    rolldownOptions: {
      input: {
        dev: resolve(coreDir, 'src/dev.ts'),
      },
      output: {
        format: 'esm',
        entryFileNames: '[name].mjs',
        chunkFileNames: 'chunks/[name]-[hash].mjs',
      },
      external: [...ALWAYS_EXTERNAL_PKGS],
    },
  },
})

watcher.on('change', (id) => {
  if (isMigrationFile(id)) {
    migrationsPending = true
  }
})

watcher.on('event', (event) => {
  if (event.code === 'BUNDLE_END') {
    event.result?.close?.()
    scheduleRestart(event.duration)
  } else if (event.code === 'ERROR') {
    console.error('[dev] build error:', event.error)
  }
})

const shutdown = async () => {
  if (shuttingDown) return
  shuttingDown = true
  await killChild()
  await watcher.close?.()
  process.exit(0)
}

process.once('SIGINT', shutdown)
process.once('SIGTERM', shutdown)
