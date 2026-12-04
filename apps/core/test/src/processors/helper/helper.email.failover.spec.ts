import { describe, expect, it, vi } from 'vitest'

import { EmailService } from '~/processors/helper/helper.email.service'

type Client = { sendMail: ReturnType<typeof vi.fn> }
type FailoverHarness = {
  clients: Array<{ provider: string; client: Client }>
  logger: { warn: ReturnType<typeof vi.fn> }
  sendThroughChain: (options: Record<string, unknown>) => Promise<unknown>
}

const createHarness = (clients: FailoverHarness['clients']) => {
  const service = Object.create(EmailService.prototype) as FailoverHarness
  service.clients = clients
  service.logger = { warn: vi.fn() }
  return service
}

const message = { from: 'f@x.com', to: 'a@x.com', subject: 's', text: 't' }

describe('EmailService provider failover', () => {
  it('uses the primary provider when it succeeds', async () => {
    const primary = { sendMail: vi.fn().mockResolvedValue('primary') }
    const fallback = { sendMail: vi.fn().mockResolvedValue('fallback') }
    const service = createHarness([
      { provider: 'smtp', client: primary },
      { provider: 'cloudflare', client: fallback },
    ])

    await expect(service.sendThroughChain(message)).resolves.toBe('primary')
    expect(fallback.sendMail).not.toHaveBeenCalled()
  })

  it('falls back in order until a provider succeeds', async () => {
    const primary = { sendMail: vi.fn().mockRejectedValue(new Error('down')) }
    const second = { sendMail: vi.fn().mockRejectedValue(new Error('403')) }
    const third = { sendMail: vi.fn().mockResolvedValue('third') }
    const service = createHarness([
      { provider: 'smtp', client: primary },
      { provider: 'cloudflare', client: second },
      { provider: 'resend', client: third },
    ])

    await expect(service.sendThroughChain(message)).resolves.toBe('third')
    expect(second.sendMail).toHaveBeenCalledWith(message)
    expect(service.logger.warn).toHaveBeenCalledTimes(2)
    expect(service.logger.warn.mock.calls[0][0]).toMatch(
      /smtp.*cloudflare.*down/,
    )
  })

  it('rethrows the last error when every provider fails', async () => {
    const service = createHarness([
      {
        provider: 'smtp',
        client: { sendMail: vi.fn().mockRejectedValue(new Error('first')) },
      },
      {
        provider: 'resend',
        client: { sendMail: vi.fn().mockRejectedValue(new Error('last')) },
      },
    ])

    await expect(service.sendThroughChain(message)).rejects.toThrow('last')
  })

  it('throws when no provider is initialized', async () => {
    await expect(createHarness([]).sendThroughChain(message)).rejects.toThrow(
      /not initialized/,
    )
  })
})
