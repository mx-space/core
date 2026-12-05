import fc from 'fast-check'
import { describe, expect, it } from 'vitest'

import { WsPresenceService } from '~/processors/gateway/ws/ws-presence.service'

/** Minimal in-memory Redis double supporting atomic Lua room pruning. */
function createInMemoryRedis() {
  const hashes = new Map<string, Map<string, string>>()
  const sets = new Map<string, Set<string>>()
  const strings = new Map<string, string>()

  const getHash = (key: string) => {
    let h = hashes.get(key)
    if (!h) {
      h = new Map()
      hashes.set(key, h)
    }
    return h
  }
  const getSet = (key: string) => {
    let s = sets.get(key)
    if (!s) {
      s = new Set()
      sets.set(key, s)
    }
    return s
  }

  return {
    async set(key: string, val: string) {
      strings.set(key, val)
      return 'OK'
    },
    async del(...keys: string[]) {
      let count = 0
      for (const k of keys) {
        if (strings.delete(k) || hashes.delete(k) || sets.delete(k)) count++
      }
      return count
    },
    async exists(key: string) {
      return strings.has(key) || hashes.has(key) || sets.has(key) ? 1 : 0
    },
    async sadd(key: string, ...members: string[]) {
      const s = getSet(key)
      let added = 0
      for (const m of members) {
        if (!s.has(m)) {
          s.add(m)
          added++
        }
      }
      return added
    },
    async srem(key: string, ...members: string[]) {
      const s = sets.get(key)
      if (!s) return 0
      let removed = 0
      for (const m of members) {
        if (s.delete(m)) removed++
      }
      return removed
    },
    async smembers(key: string) {
      return [...(sets.get(key) ?? [])]
    },
    async hset(
      key: string,
      fieldOrObj: string | Record<string, string>,
      val?: string,
    ) {
      const h = getHash(key)
      if (typeof fieldOrObj === 'string') {
        h.set(fieldOrObj, val!)
        return 1
      }
      for (const [k, v] of Object.entries(fieldOrObj)) {
        h.set(k, v)
      }
      return Object.keys(fieldOrObj).length
    },
    async hdel(key: string, ...fields: string[]) {
      const h = hashes.get(key)
      if (!h) return 0
      let removed = 0
      for (const f of fields) {
        if (h.delete(f)) removed++
      }
      if (h.size === 0) hashes.delete(key)
      return removed
    },
    async hkeys(key: string) {
      return [...(hashes.get(key)?.keys() ?? [])]
    },
    async hlen(key: string) {
      return hashes.get(key)?.size ?? 0
    },
    async hgetall(key: string) {
      const h = hashes.get(key)
      if (!h) return {}
      return Object.fromEntries(h.entries())
    },
    pipeline() {
      const ops: Array<() => Promise<unknown>> = []
      const pipe = {
        hlen(key: string) {
          ops.push(async () => hashes.get(key)?.size ?? 0)
          return pipe
        },
        async exec() {
          const results: Array<[Error | null, unknown]> = []
          for (const op of ops) {
            results.push([null, await op()])
          }
          return results
        },
      }
      return pipe
    },
    async eval(
      _script: string,
      _numKeys: number,
      roomKey: string,
      roomsKey: string,
      room: string,
      ...memberIds: string[]
    ) {
      // Mirrors PRUNE_ROOM_LUA: atomic HDEL + HLEN == 0 => DEL + SREM
      const h = hashes.get(roomKey)
      if (h) {
        for (const id of memberIds) h.delete(id)
        if (h.size === 0) {
          hashes.delete(roomKey)
          sets.get(roomsKey)?.delete(room)
          return 1
        }
      } else {
        sets.get(roomsKey)?.delete(room)
        return 1
      }
      return 0
    },
  }
}

interface PresenceModel {
  conns: Set<string>
  rooms: Map<string, Set<string>>
}

interface PresenceReal {
  nodeA: WsPresenceService
  nodeB: WsPresenceService
}

describe('WsPresenceService stateful model invariants (Suite 10)', () => {
  it('matches in-memory presence model under arbitrary multi-node connect/join/leave/disconnect sequences with zero phantom rooms', async () => {
    const connArb = fc.constantFrom('c1', 'c2', 'c3', 'c4')
    const roomArb = fc.constantFrom('r1', 'r2', 'r3')
    const nodeArb = fc.constantFrom<'A' | 'B'>('A', 'B')

    const commandsArb = fc.commands(
      [
        fc.tuple(nodeArb, connArb).map(([node, id]) => ({
          check: () => true,
          run: async (m: PresenceModel, r: PresenceReal) => {
            const svc = node === 'A' ? r.nodeA : r.nodeB
            await svc.addConnection('web', id)
            m.conns.add(id)
          },
          toString: () => `add(${node},${id})`,
        })),
        fc.tuple(nodeArb, connArb).map(([node, id]) => ({
          check: (m: Readonly<PresenceModel>) => m.conns.has(id),
          run: async (m: PresenceModel, r: PresenceReal) => {
            const svc = node === 'A' ? r.nodeA : r.nodeB
            await svc.removeConnection('web', id)
            m.conns.delete(id)
          },
          toString: () => `remove(${node},${id})`,
        })),
        fc.tuple(nodeArb, roomArb, connArb).map(([node, room, id]) => ({
          check: (m: Readonly<PresenceModel>) => m.conns.has(id),
          run: async (m: PresenceModel, r: PresenceReal) => {
            const svc = node === 'A' ? r.nodeA : r.nodeB
            await svc.joinRoom('web', room, id)
            let members = m.rooms.get(room)
            if (!members) {
              members = new Set()
              m.rooms.set(room, members)
            }
            members.add(id)
          },
          toString: () => `join(${node},${room},${id})`,
        })),
        fc.tuple(nodeArb, roomArb, connArb).map(([node, room, id]) => ({
          check: (m: Readonly<PresenceModel>) =>
            Boolean(m.rooms.get(room)?.has(id)),
          run: async (m: PresenceModel, r: PresenceReal) => {
            const svc = node === 'A' ? r.nodeA : r.nodeB
            await svc.leaveRoom('web', room, id)
            const members = m.rooms.get(room)
            members?.delete(id)
            if (members && members.size === 0) m.rooms.delete(room)
          },
          toString: () => `leave(${node},${room},${id})`,
        })),
      ],
      { maxCommands: 25 },
    )

    await fc.assert(
      fc.asyncProperty(commandsArb, async (cmds) => {
        const redis = createInMemoryRedis()
        const redisService = { getClient: () => redis } as any
        const nodeA = new WsPresenceService(redisService)
        const nodeB = new WsPresenceService(redisService)
        const model: PresenceModel = { conns: new Set(), rooms: new Map() }

        await fc.asyncModelRun(() => ({ model, real: { nodeA, nodeB } }), cmds)

        // Verify exact model parity
        const actualConns = new Set(await nodeA.connectionIds('web'))
        expect(actualConns).toEqual(model.conns)

        const actualSizes = await nodeB.roomSizes('web')
        const expectedSizes: Record<string, number> = {}
        for (const [room, members] of model.rooms) {
          expectedSizes[room] = members.size
        }
        expect(actualSizes).toEqual(expectedSizes)

        // Drain everything and verify zero phantom presence/rooms remain
        for (const [room, members] of model.rooms) {
          for (const id of members) {
            await nodeA.leaveRoom('web', room, id)
          }
        }
        for (const id of model.conns) {
          await nodeA.removeConnection('web', id)
        }
        expect(await nodeA.connectionIds('web')).toEqual([])
        expect(await nodeA.roomSizes('web')).toEqual({})
      }),
      { numRuns: 80 },
    )
  })
})
