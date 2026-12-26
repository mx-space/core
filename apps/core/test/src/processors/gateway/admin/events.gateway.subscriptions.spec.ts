import 'reflect-metadata'

import { AgentWsEvents } from '@mx-space/ai'
import { MESSAGE_METADATA } from '@nestjs/websockets/constants'
import { describe, expect, it } from 'vitest'

import { AdminEventsGateway } from '~/processors/gateway/admin/events.gateway'

// Every event the admin sends for an agent run must be subscribed on the gateway, or the
// request never reaches its handler and the client times out waiting for the ack.
const CLIENT_AGENT_EVENTS = [
  AgentWsEvents.run,
  AgentWsEvents.toolResult,
  AgentWsEvents.cancel,
  AgentWsEvents.steer,
  AgentWsEvents.functionCall,
]

describe('AdminEventsGateway subscriptions', () => {
  it('subscribes every agent event the admin sends', () => {
    const prototype = AdminEventsGateway.prototype as unknown as Record<
      string,
      unknown
    >
    const subscribed = Object.getOwnPropertyNames(prototype)
      .map((name) => prototype[name])
      .filter((value): value is object => typeof value === 'function')
      .map((fn) => Reflect.getMetadata(MESSAGE_METADATA, fn))
      .filter(Boolean)

    for (const event of CLIENT_AGENT_EVENTS) expect(subscribed).toContain(event)
  })
})
