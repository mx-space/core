import { describe, expect, it, vi } from 'vitest'

import { BusinessEvents } from '~/constants/business-event.constant'
import { createAuthGateway } from '~/processors/gateway/shared/auth.gateway'

describe('AuthGateway broadcast isolation (INV-05)', () => {
  const createHarness = () => {
    const sent: string[] = []
    const ws = {
      OPEN: 1,
      readyState: 1,
      on: vi.fn(),
      send: vi.fn((msg: string) => {
        sent.push(msg)
      }),
      close: vi.fn(),
      ping: vi.fn(),
      terminate: vi.fn(),
    }

    let resolveSession!: (val: unknown) => void
    const sessionPromise = new Promise((r) => {
      resolveSession = r
    })

    const authService = {
      getSessionUserFromHeaders: vi.fn(() => sessionPromise),
      verifyApiKey: vi.fn(async () => null),
      isOwnerReaderId: vi.fn(async () => false),
    }

    let localDeliver!: (frame: any) => void
    const bus = {
      register: vi.fn((_ns: string, cb: (frame: any) => void) => {
        localDeliver = cb
        return () => {}
      }),
      publish: vi.fn(),
    }

    const presence = {
      registerLocalIndex: vi.fn(),
      addConnection: vi.fn(async () => {}),
      removeConnection: vi.fn(async () => {}),
      leaveRoom: vi.fn(async () => {}),
    }

    const AdminGateway = createAuthGateway({ namespace: 'admin' })
    const gateway = new AdminGateway(
      authService as any,
      bus as any,
      presence as any,
    )
    gateway.onModuleInit()

    return {
      ws,
      sent,
      gateway,
      presence,
      resolveSession,
      deliver: (frame: any) => localDeliver(frame),
    }
  }

  it('never delivers admin broadcasts to an unauthenticated socket while auth is pending', async () => {
    const { ws, sent, gateway, presence, resolveSession, deliver } =
      createHarness()

    const connectPromise = gateway.handleConnection(
      ws as any,
      { headers: { cookie: 'better-auth.session_token=invalid' } } as any,
    )

    // Allow addConnection to settle while getSessionUserFromHeaders is still pending
    await Promise.resolve()
    await Promise.resolve()

    deliver({
      ns: 'admin',
      event: BusinessEvents.COMMENT_CREATE,
      payload: { secret: 'admin-only' },
    })

    expect(sent).toEqual([])

    resolveSession(null)
    await connectPromise

    // Only AUTH_FAILED is sent; rejected socket is closed and released immediately
    expect(ws.close).toHaveBeenCalledWith(4401, 'auth failed')
    expect(presence.removeConnection).toHaveBeenCalled()
    expect(sent.some((m) => m.includes('admin-only'))).toBe(false)
  })

  it('delivers admin broadcasts after owner authentication completes', async () => {
    const { ws, sent, gateway, resolveSession, deliver } = createHarness()

    const connectPromise = gateway.handleConnection(
      ws as any,
      { headers: { cookie: 'better-auth.session_token=valid' } } as any,
    )

    resolveSession({
      user: { role: 'owner' },
      session: { token: 'tok-1' },
    })
    await connectPromise

    deliver({
      ns: 'admin',
      event: BusinessEvents.COMMENT_CREATE,
      payload: { ok: true },
    })

    expect(sent.some((m) => m.includes('"ok":true'))).toBe(true)
  })
})
