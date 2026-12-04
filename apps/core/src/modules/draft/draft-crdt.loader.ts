import type { VersionVector } from 'loro-crdt'

import type * as CrdtDoc from './draft-crdt.doc'

export type CrdtRuntime = typeof CrdtDoc & {
  VersionVector: typeof VersionVector
}

let runtime: Promise<CrdtRuntime> | undefined

// loro-crdt compiles a multi-megabyte wasm module on import; keep it off the boot path.
export const loadCrdtRuntime = (): Promise<CrdtRuntime> => {
  runtime ??= Promise.all([import('./draft-crdt.doc'), import('loro-crdt')])
    .then(([doc, loro]) => ({ ...doc, VersionVector: loro.VersionVector }))
    .catch((error) => {
      runtime = undefined
      throw error
    })
  return runtime
}
