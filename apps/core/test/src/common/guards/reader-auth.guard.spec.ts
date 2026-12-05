import type { ExecutionContext } from '@nestjs/common'
import { describe, expect, it, vi } from 'vitest'

import { ReaderAuthGuard } from '~/common/guards/reader-auth.guard'

const createHttpContext = () => {
  const request: Record<string, any> = { headers: {} }
  const context = {
    getType: () => 'http',
    switchToHttp: () => ({ getRequest: () => request }),
  } as unknown as ExecutionContext
  return { context, request }
}

describe('ReaderAuthGuard (INV-14)', () => {
  it('keeps isAuthenticated aligned with hasAdminAccess=false for non-owner readers', async () => {
    const authService = {
      getSessionUser: vi.fn().mockResolvedValue({
        user: { id: 'reader-1', role: 'reader', name: 'Alice' },
      }),
    }
    const guard = new ReaderAuthGuard(authService as any)
    const { context, request } = createHttpContext()

    await expect(guard.canActivate(context)).resolves.toBe(true)
    expect(request.readerId).toBe('reader-1')
    expect(request.hasReaderIdentity).toBe(true)
    expect(request.hasAdminAccess).toBe(false)
    expect(request.isAuthenticated).toBe(false)
    expect(request.isGuest).toBe(false)
  })

  it('sets both hasAdminAccess and isAuthenticated to true for owner sessions', async () => {
    const authService = {
      getSessionUser: vi.fn().mockResolvedValue({
        user: { id: 'owner-1', role: 'owner', name: 'Owner' },
      }),
    }
    const guard = new ReaderAuthGuard(authService as any)
    const { context, request } = createHttpContext()

    await expect(guard.canActivate(context)).resolves.toBe(true)
    expect(request.readerId).toBe('owner-1')
    expect(request.hasReaderIdentity).toBe(true)
    expect(request.hasAdminAccess).toBe(true)
    expect(request.isAuthenticated).toBe(true)
    expect(request.isGuest).toBe(false)
  })
})
