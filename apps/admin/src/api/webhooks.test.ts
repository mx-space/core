import { afterEach, describe, expect, it, vi } from 'vitest'

import { clearWebhookDispatches, redispatchWebhook } from './webhooks'

function mockFetch() {
  return vi.spyOn(globalThis, 'fetch').mockResolvedValue({
    ok: true,
    status: 200,
    json: async () => ({ data: null }),
  } as Response)
}

function lastRequest(fetchMock: ReturnType<typeof mockFetch>) {
  const [input, init] = fetchMock.mock.calls[0]
  return {
    method: (init?.method ?? 'GET').toUpperCase(),
    path: new URL(String(input), 'http://localhost').pathname,
  }
}

describe('webhook dispatch api', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('redispatches a delivery by its event id', async () => {
    const fetchMock = mockFetch()
    await redispatchWebhook('evt_42')
    const request = lastRequest(fetchMock)
    expect(request.method).toBe('POST')
    expect(request.path.endsWith('/webhooks/redispatch/evt_42')).toBe(true)
  })

  it('clears every delivery record of a webhook', async () => {
    const fetchMock = mockFetch()
    await clearWebhookDispatches('hook_7')
    const request = lastRequest(fetchMock)
    expect(request.method).toBe('DELETE')
    expect(request.path.endsWith('/webhooks/clear/hook_7')).toBe(true)
  })
})
