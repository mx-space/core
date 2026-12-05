import type { QueryClient } from '@tanstack/react-query'
import { useQueryClient } from '@tanstack/react-query'
import { useSyncExternalStore } from 'react'

import type { PendingCommentStateOp } from '../utils/pending-comment-state'

interface PendingStore {
  ops: ReadonlyArray<PendingCommentStateOp>
  listeners: Set<() => void>
  subscribe: (listener: () => void) => () => void
}

const stores = new WeakMap<QueryClient, PendingStore>()

function storeOf(client: QueryClient): PendingStore {
  let store = stores.get(client)
  if (!store) {
    const listeners = new Set<() => void>()
    store = {
      listeners,
      ops: [],
      subscribe: (listener) => {
        listeners.add(listener)
        return () => listeners.delete(listener)
      },
    }
    stores.set(client, store)
  }
  return store
}

function setOps(
  store: PendingStore,
  ops: ReadonlyArray<PendingCommentStateOp>,
) {
  store.ops = ops
  for (const listener of store.listeners) listener()
}

export function addPendingCommentState(
  client: QueryClient,
  op: PendingCommentStateOp,
) {
  const store = storeOf(client)
  setOps(store, [...store.ops, op])
  return () =>
    setOps(
      store,
      store.ops.filter((entry) => entry !== op),
    )
}

export function usePendingCommentStates() {
  const store = storeOf(useQueryClient())
  return useSyncExternalStore(store.subscribe, () => store.ops)
}
