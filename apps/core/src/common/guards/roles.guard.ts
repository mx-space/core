import type { CanActivate, ExecutionContext } from '@nestjs/common'
import { Injectable } from '@nestjs/common'

import { AuthService } from '~/modules/auth/auth.service'
import { ConfigsService } from '~/modules/configs/configs.service'
import { isHttpExecutionContext } from '~/transformers/get-req.transformer'

import { AuthGuard } from './auth.guard'

@Injectable()
export class RolesGuard extends AuthGuard implements CanActivate {
  constructor(
    protected readonly authService: AuthService,
    protected readonly configs: ConfigsService,
  ) {
    super(authService)
  }

  async canActivate(context: ExecutionContext): Promise<boolean> {
    if (!isHttpExecutionContext(context)) {
      return true
    }

    const request = this.getRequest(context)
    let session: Awaited<ReturnType<AuthService['getSessionUser']>> = null
    let sessionFailed = false
    try {
      session = await this.authService.getSessionUser(request)
    } catch {
      sessionFailed = true
    }

    let hasAdminAccess = false
    if (session?.user?.role === 'owner') {
      this.attachUserAndToken(
        request,
        session.user as any,
        session.session?.token || '',
      )
      hasAdminAccess = true
    } else if (
      this.authService.getApiKeyFromRequest({ headers: request.headers })
    ) {
      try {
        await super.canActivate(context)
        hasAdminAccess = true
      } catch {
        // Reader sessions can still authorize routes after owner authentication fails.
      }
    }

    if (sessionFailed) {
      session = await this.authService.getSessionUser(request)
    }

    const readerId = session?.user?.id || request.user?.id
    const authProvider = session?.provider
    const hasReaderIdentity = !!readerId

    if (readerId) {
      request.readerId = readerId
    }

    if (authProvider) {
      request.authProvider = authProvider
    }

    request.hasAdminAccess = hasAdminAccess
    request.hasReaderIdentity = hasReaderIdentity
    request.isGuest = !hasReaderIdentity
    request.isAuthenticated = hasAdminAccess

    return true
  }
}
