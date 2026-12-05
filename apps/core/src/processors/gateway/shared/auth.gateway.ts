import type { IncomingMessage } from 'node:http'

import { OnEvent } from '@nestjs/event-emitter'
import type { WebSocket } from 'ws'

import { EventBusEvents } from '~/constants/event-bus.constant'
import { AuthService } from '~/modules/auth/auth.service'

import { BusinessEvents } from '../../../constants/business-event.constant'
import type { WsBusFrame, WsConnection, WsNamespace } from '../ws/ws.types'
import { WsBusService } from '../ws/ws-bus.service'
import { WsGatewayBase } from '../ws/ws-gateway.base'
import { WsPresenceService } from '../ws/ws-presence.service'

export type AuthGatewayOptions = {
  namespace: WsNamespace
}

const AUTH_FAILED_CLOSE_CODE = 4401

export const createAuthGateway = (options: AuthGatewayOptions) => {
  const { namespace } = options

  class AuthGateway extends WsGatewayBase {
    constructor(
      protected readonly authService: AuthService,
      bus: WsBusService,
      presence: WsPresenceService,
    ) {
      super(namespace, bus, presence)
    }

    private roleGeneration = 0
    private readonly authenticated = new WeakSet<WsConnection>()

    // Message handlers run as soon as the socket is tracked, before the auth lookup settles,
    // and keep running while a rejected socket is closing.
    protected isAuthenticated(conn: WsConnection) {
      return this.authenticated.has(conn)
    }

    protected override canDeliver(conn: WsConnection) {
      return this.isAuthenticated(conn)
    }
    tokenSocketIdMap = new Map<string, Set<string>>()
    private readonly socketIdTokenMap = new Map<string, string>()

    protected bindToken(token: string, conn: WsConnection) {
      const ids = this.tokenSocketIdMap.get(token) ?? new Set<string>()
      ids.add(conn.id)
      this.tokenSocketIdMap.set(token, ids)
      this.socketIdTokenMap.set(conn.id, token)
    }

    protected unbindToken(conn: WsConnection) {
      const token = this.socketIdTokenMap.get(conn.id)
      if (!token) return
      this.socketIdTokenMap.delete(conn.id)
      const ids = this.tokenSocketIdMap.get(token)
      ids?.delete(conn.id)
      if (!ids?.size) this.tokenSocketIdMap.delete(token)
    }

    authFailed(conn: WsConnection) {
      this.authenticated.delete(conn)
      this.sendTo(conn, BusinessEvents.AUTH_FAILED, 'Authentication failed')
      conn.ws.close(AUTH_FAILED_CLOSE_CODE, 'auth failed')
      void this.releaseConnection(conn)
    }

    async handleConnection(ws: WebSocket, request: IncomingMessage) {
      const generation = this.roleGeneration
      const conn = this.trackConnection(ws)
      await this.presence.addConnection(namespace, conn.id)

      const { cookie, origin, authorization } = request.headers
      if (cookie || authorization) {
        const headers = new Headers()
        if (cookie) headers.set('cookie', cookie)
        if (authorization) headers.set('authorization', authorization)
        if (origin) {
          headers.set('origin', origin)
        }
        const session =
          await this.authService.getSessionUserFromHeaders(headers)
        if (session?.user?.role === 'owner') {
          return this.completeConnection(
            conn,
            session.session?.token,
            generation,
          )
        }
      }

      const headerApiKey = request.headers['x-api-key']
      const headerAuthorization = request.headers.authorization
      const apiKey =
        (Array.isArray(headerApiKey) ? headerApiKey[0] : headerApiKey) ||
        headerAuthorization
      if (!apiKey) {
        return this.authFailed(conn)
      }

      const token = apiKey.replace(/^bearer\s+/i, '')
      const result = await this.authService.verifyApiKey(token)
      if (
        !result ||
        !(await this.authService.isOwnerReaderId(result.referenceId))
      ) {
        return this.authFailed(conn)
      }

      this.completeConnection(conn, result.id, generation)
    }

    // A close during the auth lookups already unbound this connection; binding
    // now would strand the token entry, since nothing unbinds it again.
    private completeConnection(
      conn: WsConnection,
      token: string | undefined,
      generation: number,
    ) {
      if (!this.resolveConnection(conn.ws)) return
      if (generation !== this.roleGeneration) return this.authFailed(conn)
      this.authenticated.add(conn)
      this.sendConnectGreeting(conn)
      if (token) this.bindToken(token, conn)
    }

    async handleDisconnect(ws: WebSocket) {
      const conn = this.resolveConnection(ws)
      if (!conn) return

      await this.releaseConnection(conn)
      this.unbindToken(conn)
      this.sendDisconnectGreeting(conn)
    }

    @OnEvent(EventBusEvents.TokenExpired)
    handleTokenExpired(token: string) {
      const closed = this.closeExpiredToken(token)
      this.bus.publish({
        ns: this.namespace,
        event: EventBusEvents.TokenExpired,
        payload: token,
      })
      return closed
    }

    @OnEvent(EventBusEvents.OwnerRolesChanged)
    handleOwnerRolesChanged() {
      this.closeForRoleChange()
      this.bus.publish({
        ns: this.namespace,
        event: EventBusEvents.OwnerRolesChanged,
      })
    }

    private closeForRoleChange() {
      this.roleGeneration++
      for (const conn of this.registry.all()) {
        this.authFailed(conn)
        void this.handleDisconnect(conn.ws)
      }
    }

    protected override deliverLocal(frame: WsBusFrame) {
      if (frame.event === EventBusEvents.OwnerRolesChanged) {
        this.closeForRoleChange()
        return
      }
      if (
        frame.event === EventBusEvents.TokenExpired &&
        typeof frame.payload === 'string'
      ) {
        this.closeExpiredToken(frame.payload)
        return
      }
      super.deliverLocal(frame)
    }

    private closeExpiredToken(token: string) {
      const ids = this.tokenSocketIdMap.get(token)
      if (!ids) return false
      for (const id of ids) {
        const conn = this.registry.get(id)
        if (!conn) continue
        conn.ws.close(AUTH_FAILED_CLOSE_CODE, 'token expired')
        void this.handleDisconnect(conn.ws)
      }
      this.tokenSocketIdMap.delete(token)
      return true
    }
  }

  return AuthGateway
}
