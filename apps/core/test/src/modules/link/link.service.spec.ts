import { describe, expect, it, vi } from 'vitest'

import { AppException } from '~/common/errors/exception.types'
import { LinkService } from '~/modules/link/link.service'
import { LinkState } from '~/modules/link/link.types'

const input = {
  url: 'https://friend.example/',
  name: 'Friend',
  description: 'A personal blog',
  author: 'Alice',
}

function createService(existing: { id: string; state: LinkState } | null) {
  const linkRepository = {
    findByUrlOrName: vi.fn().mockResolvedValue(existing),
    create: vi.fn().mockResolvedValue({ id: 'new' }),
    updateState: vi.fn().mockResolvedValue({ id: existing?.id }),
  }
  const configsService = {
    get: vi.fn().mockResolvedValue({ allowSubPath: false }),
  }
  const guard = {
    assertSiteAcceptable: vi
      .fn()
      .mockRejectedValue(new AppException('LINK_SITE_UNREACHABLE', 'x', 422)),
  }
  const service = new LinkService(
    linkRepository as any,
    {} as any,
    configsService as any,
    {} as any,
    { broadcast: vi.fn() } as any,
    {} as any,
    {} as any,
    guard as any,
  )
  return { service, linkRepository, guard }
}

describe('LinkService.applyForLink', () => {
  it('does not create a new link when the site check fails', async () => {
    const { service, linkRepository } = createService(null)

    await expect(service.applyForLink(input)).rejects.toMatchObject({
      code: 'LINK_SITE_UNREACHABLE',
    })
    expect(linkRepository.create).not.toHaveBeenCalled()
  })

  it('does not reopen a rejected link when the site check fails', async () => {
    const { service, linkRepository } = createService({
      id: 'old',
      state: LinkState.Reject,
    })

    await expect(service.applyForLink(input)).rejects.toMatchObject({
      code: 'LINK_SITE_UNREACHABLE',
    })
    expect(linkRepository.updateState).not.toHaveBeenCalled()
  })

  it('rejects a duplicate before probing the site', async () => {
    const { service, guard } = createService({
      id: 'old',
      state: LinkState.Audit,
    })

    await expect(service.applyForLink(input)).rejects.toMatchObject({
      code: 'DUPLICATE_LINK',
    })
    expect(guard.assertSiteAcceptable).not.toHaveBeenCalled()
  })
})
