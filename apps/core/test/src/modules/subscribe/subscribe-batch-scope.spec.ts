import { describe, expect, it, vi } from 'vitest'

import { SubscribeService } from '~/modules/subscribe/subscribe.service'

function makeService() {
  const repo = {
    deleteAll: vi.fn(async () => 9),
    deleteByEmails: vi.fn(async () => 1),
    deleteMatching: vi.fn(async () => 2),
  }
  const service = new SubscribeService(
    repo as never,
    { on: vi.fn(), registerHandler: vi.fn(() => vi.fn()) } as never,
    {} as never,
    {} as never,
    {} as never,
    { registerEmailType: vi.fn() } as never,
    {} as never,
    { getClient: () => ({}) } as never,
  )
  return { repo, service }
}

describe('SubscribeService.unsubscribeBatch scope', () => {
  it('deletes only the searched subscribers when select-all carries a search', async () => {
    const { repo, service } = makeService()
    await expect(
      service.unsubscribeBatch(undefined, true, 'gmail'),
    ).resolves.toBe(2)
    expect(repo.deleteMatching).toHaveBeenCalledWith('gmail')
    expect(repo.deleteAll).not.toHaveBeenCalled()
  })

  it('deletes everyone only when select-all has no search', async () => {
    const { repo, service } = makeService()
    await expect(service.unsubscribeBatch(undefined, true)).resolves.toBe(9)
    expect(repo.deleteMatching).not.toHaveBeenCalled()
  })
})
