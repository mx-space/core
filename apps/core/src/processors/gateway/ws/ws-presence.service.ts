import { randomBytes } from 'node:crypto'
import { hostname } from 'node:os'

import {
  Injectable,
  Logger,
  type OnModuleDestroy,
  type OnModuleInit,
} from '@nestjs/common'

import { RedisKeys } from '~/constants/cache.constant'
import { isTest } from '~/global/env.global'
import { getRedisKey } from '~/utils/redis.util'

import { RedisService } from '../../redis/redis.service'
import type { WsLocalSnapshot, WsNamespace } from './ws.types'

const NODE_TTL_SECONDS = 30
const HEARTBEAT_MS = 10_000
const SWEEP_MS = 60_000
const WS_NAMESPACES: WsNamespace[] = ['web', 'admin']

// KEYS[1] = room hash, KEYS[2] = rooms set, ARGV[1] = room name, ARGV[2..] = member ids to HDEL first (optional)
const ROOM_PRUNE_SCRIPT = `
if #ARGV > 1 then
  redis.call('HDEL', KEYS[1], unpack(ARGV, 2))
end
if redis.call('HLEN', KEYS[1]) == 0 then
  redis.call('DEL', KEYS[1])
  redis.call('SREM', KEYS[2], ARGV[1])
  return 1
end
return 0
`

@Injectable()
export class WsPresenceService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(WsPresenceService.name)
  readonly nodeId = `${hostname()}-${process.pid}-${randomBytes(2).toString('hex')}`

  private readonly localIndexes = new Map<WsNamespace, () => WsLocalSnapshot>()

  private heartbeatTimer?: ReturnType<typeof setInterval>
  private sweepTimer?: ReturnType<typeof setInterval>

  constructor(private readonly redisService: RedisService) {}

  private get redis() {
    return this.redisService.getClient()
  }

  private nodeKey(): string {
    return getRedisKey(RedisKeys.WsNode, this.nodeId)
  }

  private nodesKey(): string {
    return getRedisKey(RedisKeys.WsNodes)
  }

  private connsKey(ns: WsNamespace): string {
    return getRedisKey(RedisKeys.WsConns, ns)
  }

  private roomKey(ns: WsNamespace, room: string): string {
    return getRedisKey(RedisKeys.WsRoom, ns, room)
  }

  private roomsKey(ns: WsNamespace): string {
    return getRedisKey(RedisKeys.WsRooms, ns)
  }

  private async pruneRoomIfEmpty(
    ns: WsNamespace,
    room: string,
    memberIdsToRemove: string[] = [],
  ): Promise<void> {
    await this.redis.eval(
      ROOM_PRUNE_SCRIPT,
      2,
      this.roomKey(ns, room),
      this.roomsKey(ns),
      room,
      ...memberIdsToRemove,
    )
  }

  async onModuleInit(): Promise<void> {
    if (isTest) {
      await this.heartbeat()
    } else if (this.redisService.isReady?.()) {
      void this.heartbeat()
    } else {
      void this.redisService
        .waitForReady?.()
        .then(() => this.heartbeat())
        .catch(() => undefined)
    }
    this.heartbeatTimer = setInterval(() => void this.heartbeat(), HEARTBEAT_MS)
    this.heartbeatTimer.unref?.()
    this.sweepTimer = setInterval(() => void this.sweepOnce(), SWEEP_MS)
    this.sweepTimer.unref?.()
  }

  async onModuleDestroy(): Promise<void> {
    if (this.heartbeatTimer) clearInterval(this.heartbeatTimer)
    if (this.sweepTimer) clearInterval(this.sweepTimer)
    this.heartbeatTimer = undefined
    this.sweepTimer = undefined

    // Reclaim our own conn/room entries before deregistering: sweepOnce only
    // discovers node ids still in the nodes set, so anything left behind after
    // the srem below would be unreclaimable phantom state.
    await this.sweepDeadNode(this.nodeId).catch(() => undefined)
    await this.redis.del(this.nodeKey()).catch(() => undefined)
    await this.redis.srem(this.nodesKey(), this.nodeId).catch(() => undefined)
  }

  private async heartbeat(): Promise<void> {
    try {
      await Promise.all([
        this.redis.set(this.nodeKey(), '1', 'EX', NODE_TTL_SECONDS),
        this.redis.sadd(this.nodesKey(), this.nodeId),
      ])
    } catch (error) {
      this.warn('Failed to send ws presence heartbeat', error)
    }
  }

  async addConnection(ns: WsNamespace, id: string): Promise<void> {
    try {
      await this.redis.hset(this.connsKey(ns), id, this.nodeId)
    } catch (error) {
      this.warn('Failed to register ws connection', error)
    }
  }

  async removeConnection(ns: WsNamespace, id: string): Promise<void> {
    try {
      await this.redis.hdel(this.connsKey(ns), id)
    } catch (error) {
      this.warn('Failed to remove ws connection', error)
    }
  }

  async joinRoom(ns: WsNamespace, room: string, id: string): Promise<void> {
    try {
      await this.redis.hset(this.roomKey(ns, room), id, this.nodeId)
      await this.redis.sadd(this.roomsKey(ns), room)
    } catch (error) {
      this.warn('Failed to join ws room', error)
    }
  }

  async leaveRoom(ns: WsNamespace, room: string, id: string): Promise<void> {
    try {
      await this.pruneRoomIfEmpty(ns, room, [id])
    } catch (error) {
      this.warn('Failed to leave ws room', error)
    }
  }

  async roomMemberIds(ns: WsNamespace, room: string): Promise<string[]> {
    try {
      return await this.redis.hkeys(this.roomKey(ns, room))
    } catch (error) {
      this.warn('Failed to read ws room members', error)
      return []
    }
  }

  // Destructive operations must stop when presence cannot be checked.
  async roomHasMembers(ns: WsNamespace, room: string): Promise<boolean> {
    return (await this.redis.hlen(this.roomKey(ns, room))) > 0
  }

  async connectionIds(ns: WsNamespace): Promise<string[]> {
    try {
      return await this.redis.hkeys(this.connsKey(ns))
    } catch (error) {
      this.warn('Failed to read ws connections', error)
      return []
    }
  }

  async roomSizes(ns: WsNamespace): Promise<Record<string, number>> {
    try {
      const rooms = await this.redis.smembers(this.roomsKey(ns))
      if (rooms.length === 0) return {}

      const pipeline = this.redis.pipeline()
      for (const room of rooms) pipeline.hlen(this.roomKey(ns, room))
      const results = await pipeline.exec()

      const sizes: Record<string, number> = {}
      const empties: string[] = []
      results?.forEach(([err, value], index) => {
        const room = rooms[index]
        if (err) {
          this.warn(`Failed to read ws room size for "${room}"`, err)
          return
        }
        const size = typeof value === 'number' ? value : 0
        if (size === 0) {
          empties.push(room)
          return
        }
        sizes[room] = size
      })

      if (empties.length > 0) {
        await Promise.all(
          empties.map((room) => this.pruneRoomIfEmpty(ns, room)),
        )
      }

      return sizes
    } catch (error) {
      this.warn('Failed to read ws room sizes', error)
      return {}
    }
  }

  registerLocalIndex(ns: WsNamespace, snapshot: () => WsLocalSnapshot): void {
    this.localIndexes.set(ns, snapshot)
  }

  async sweepOnce(): Promise<void> {
    try {
      const nodeIds = await this.redis.smembers(this.nodesKey())
      for (const nodeId of nodeIds) {
        const alive = await this.redis.exists(
          getRedisKey(RedisKeys.WsNode, nodeId),
        )
        if (alive) continue
        await this.sweepDeadNode(nodeId)
      }
      await this.reconcileOwnEntries()
    } catch (error) {
      this.warn('Failed to sweep ws presence', error)
    }
  }

  // Writes that fail during connect/disconnect (transient redis outage) leave
  // this still-alive node's records diverged from local truth in both
  // directions, and the dead-node sweep can never touch them. Reconcile: drop
  // owned entries with no live connection, and re-add live connections and
  // room memberships the registry knows but redis lost.
  private async reconcileOwnEntries(): Promise<void> {
    for (const ns of WS_NAMESPACES) {
      const snapshot = this.localIndexes.get(ns)
      if (!snapshot) continue
      const { conns: liveConns, rooms: liveRooms } = snapshot()
      const live = new Set(liveConns)

      const conns = await this.redis.hgetall(this.connsKey(ns))
      const zombies = Object.entries(conns)
        .filter(([id, owner]) => owner === this.nodeId && !live.has(id))
        .map(([id]) => id)

      if (zombies.length > 0) {
        await this.redis.hdel(this.connsKey(ns), ...zombies)
        await this.redis.hdel(getRedisKey(RedisKeys.Socket), ...zombies)
      }

      const missingConns = liveConns.filter((id) => !(id in conns))
      if (missingConns.length > 0) {
        await this.redis.hset(
          this.connsKey(ns),
          Object.fromEntries(missingConns.map((id) => [id, this.nodeId])),
        )
      }

      const rooms = await this.redis.smembers(this.roomsKey(ns))
      if (rooms.length > 0) {
        const roomMemberMaps = await Promise.all(
          rooms.map((room) => this.redis.hgetall(this.roomKey(ns, room))),
        )
        await Promise.all(
          rooms.map(async (room, idx) => {
            const members = roomMemberMaps[idx]
            const deadMembers = Object.entries(members)
              .filter(([id, owner]) => owner === this.nodeId && !live.has(id))
              .map(([id]) => id)
            if (deadMembers.length === 0) return

            await this.pruneRoomIfEmpty(ns, room, deadMembers)
          }),
        )
      }

      const liveRoomEntries = Object.entries(liveRooms)
      if (liveRoomEntries.length > 0) {
        const liveRoomMaps = await Promise.all(
          liveRoomEntries.map(([room]) =>
            this.redis.hgetall(this.roomKey(ns, room)),
          ),
        )
        await Promise.all(
          liveRoomEntries.map(async ([room, memberIds], idx) => {
            const members = liveRoomMaps[idx]
            const missing = memberIds.filter(
              (id) => live.has(id) && !(id in members),
            )
            if (missing.length === 0) return
            await this.redis.hset(
              this.roomKey(ns, room),
              Object.fromEntries(missing.map((id) => [id, this.nodeId])),
            )
            await this.redis.sadd(this.roomsKey(ns), room)
          }),
        )
      }
    }
  }

  private async sweepDeadNode(deadNodeId: string): Promise<void> {
    for (const ns of WS_NAMESPACES) {
      const conns = await this.redis.hgetall(this.connsKey(ns))
      const deadIds = Object.entries(conns)
        .filter(([, owner]) => owner === deadNodeId)
        .map(([id]) => id)

      if (deadIds.length > 0) {
        await this.redis.hdel(this.connsKey(ns), ...deadIds)
        await this.redis.hdel(getRedisKey(RedisKeys.Socket), ...deadIds)
      }

      const rooms = await this.redis.smembers(this.roomsKey(ns))
      if (rooms.length > 0) {
        const roomMemberMaps = await Promise.all(
          rooms.map((room) => this.redis.hgetall(this.roomKey(ns, room))),
        )
        await Promise.all(
          rooms.map(async (room, idx) => {
            const members = roomMemberMaps[idx]
            const deadMembers = Object.entries(members)
              .filter(([, owner]) => owner === deadNodeId)
              .map(([id]) => id)
            if (deadMembers.length === 0) return

            await this.pruneRoomIfEmpty(ns, room, deadMembers)
          }),
        )
      }
    }

    await this.redis.srem(this.nodesKey(), deadNodeId)
  }

  private warn(message: string, error: unknown): void {
    this.logger.warn(
      `${message}: ${error instanceof Error ? error.message : String(error)}`,
    )
  }
}
