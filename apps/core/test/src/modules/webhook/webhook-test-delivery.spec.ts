import { beforeEach, describe, expect, it, vi } from 'vitest'

import { WebhookService } from '~/modules/webhook/webhook.service'

const hook = {
  id: '7000000000000001000',
  payloadUrl: 'https://93.184.216.34/hook',
  events: ['all'],
  enabled: true,
  scope: 1,
  secret: 'shh',
}

function makeService(fetchRaw: ReturnType<typeof vi.fn>) {
  const repo = {
    findById: vi.fn(async (id: string) => (id === hook.id ? hook : null)),
    logEvent: vi.fn(async (input: Record<string, unknown>) => ({
      id: 'evt_1',
      ...input,
    })),
    updateEvent: vi.fn(async () => undefined),
  }
  const service = new WebhookService(
    repo as any,
    { fetch: { raw: fetchRaw } } as any,
    { registerHandler: vi.fn(() => () => undefined) } as any,
    { enrichPayload: vi.fn(async (_e: string, p: unknown) => p) } as any,
  )
  return { repo, service }
}

describe('WebhookService.testWebhook', () => {
  let fetchRaw: ReturnType<typeof vi.fn>

  beforeEach(() => {
    fetchRaw = vi.fn(async () => ({
      status: 204,
      headers: new Headers({ 'x-ok': '1' }),
      _data: undefined,
    }))
  })

  it('rejects an unknown webhook with WEBHOOK_NOT_FOUND', async () => {
    const { service } = makeService(fetchRaw)
    await expect(
      service.testWebhook('missing', 'post.create'),
    ).rejects.toMatchObject({ code: 'WEBHOOK_NOT_FOUND' })
    expect(fetchRaw).not.toHaveBeenCalled()
  })

  it('rejects an event the server does not emit', async () => {
    const { service } = makeService(fetchRaw)
    await expect(
      service.testWebhook(hook.id, 'NOT_AN_EVENT'),
    ).rejects.toMatchObject({ code: 'INVALID_PARAMETER' })
    expect(fetchRaw).not.toHaveBeenCalled()
  })

  it('delivers once without retries, marks the record as a test, and reports the outcome', async () => {
    const { repo, service } = makeService(fetchRaw)
    const result = await service.testWebhook(hook.id, 'post.create')

    expect(result).toMatchObject({
      eventId: 'evt_1',
      status: 204,
      success: true,
    })
    expect(result.durationMs).toBeGreaterThanOrEqual(0)

    expect(fetchRaw).toHaveBeenCalledTimes(1)
    expect(fetchRaw.mock.calls[0][1]).toMatchObject({ retry: 0 })

    const logged = repo.logEvent.mock.calls[0][0]
    expect(logged.event).toBe('post.create')
    expect(logged.headers['X-Webhook-Test']).toBe('true')
    expect(logged.payload).toMatchObject({ test: true, event: 'post.create' })
    expect(repo.updateEvent).toHaveBeenCalledWith(
      'evt_1',
      expect.objectContaining({ status: 204, success: true }),
    )
  })

  it('reports the receiver status when the receiver answers with an error', async () => {
    fetchRaw.mockRejectedValueOnce({
      response: { status: 500, headers: new Headers(), _data: 'boom' },
    })
    const { service } = makeService(fetchRaw)
    const result = await service.testWebhook(hook.id, 'post.create')
    expect(result).toMatchObject({ status: 500, success: false })
  })

  it('returns a trimmed excerpt of a text response body', async () => {
    fetchRaw.mockResolvedValueOnce({
      status: 200,
      headers: new Headers({ 'set-cookie': 'sid=1' }),
      _data: '  ok, received  ',
    })
    const { service } = makeService(fetchRaw)
    const result = await service.testWebhook(hook.id, 'post.create')
    expect(result.responseExcerpt).toBe('ok, received')
    expect(JSON.stringify(result)).not.toContain('sid=1')
    expect(JSON.stringify(result)).not.toContain(hook.secret)
  })

  it('serializes a JSON response body into the excerpt', async () => {
    fetchRaw.mockResolvedValueOnce({
      status: 200,
      headers: new Headers(),
      _data: { ok: true, id: 3 },
    })
    const { service } = makeService(fetchRaw)
    const result = await service.testWebhook(hook.id, 'post.create')
    expect(result.responseExcerpt).toBe('{"ok":true,"id":3}')
  })

  it('caps the excerpt at 500 characters', async () => {
    fetchRaw.mockResolvedValueOnce({
      status: 200,
      headers: new Headers(),
      _data: 'x'.repeat(2000),
    })
    const { service } = makeService(fetchRaw)
    const result = await service.testWebhook(hook.id, 'post.create')
    expect(result.responseExcerpt).toHaveLength(500)
  })

  it('omits the excerpt for an empty or whitespace body', async () => {
    fetchRaw.mockResolvedValueOnce({
      status: 200,
      headers: new Headers(),
      _data: '   ',
    })
    const { service } = makeService(fetchRaw)
    const empty = await service.testWebhook(hook.id, 'post.create')
    const none = await service.testWebhook(hook.id, 'post.create')
    expect(empty.responseExcerpt).toBeUndefined()
    expect(none.responseExcerpt).toBeUndefined()
  })

  it('includes the error body excerpt when the receiver rejects', async () => {
    fetchRaw.mockRejectedValueOnce({
      response: { status: 422, headers: new Headers(), _data: 'bad payload' },
    })
    const { service } = makeService(fetchRaw)
    const result = await service.testWebhook(hook.id, 'post.create')
    expect(result).toMatchObject({
      status: 422,
      success: false,
      responseExcerpt: 'bad payload',
    })
  })

  it('reports a network failure as status 0 and records it', async () => {
    fetchRaw.mockRejectedValueOnce(new Error('ECONNREFUSED'))
    const { repo, service } = makeService(fetchRaw)
    const result = await service.testWebhook(hook.id, 'post.create')
    expect(result).toMatchObject({ status: 0, success: false })
    expect(repo.updateEvent).toHaveBeenCalledWith(
      'evt_1',
      expect.objectContaining({ status: 0, success: false }),
    )
  })
})
