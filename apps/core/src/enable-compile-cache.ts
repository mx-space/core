import { enableCompileCache } from 'node:module'

// Must execute before any heavy ESM static imports so V8 caches bytecode for
// the entire module graph (Node 22.8+ / 26+).
try {
  enableCompileCache()
} catch {
  // Ignore on read-only filesystems or restricted environments.
}
