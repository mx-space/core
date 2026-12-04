import { describe, expect, it, vi } from 'vitest'

import {
  createCloudflareMailClient,
  toCloudflareSendPayload,
} from '~/processors/helper/helper.email.cloudflare'

const okBody = (result: Record<string, unknown> = {}) => ({
  success: true,
  errors: [],
  messages: [],
  result: {
    message_id: '<id@x.com>',
    delivered: ['to@x.com'],
    permanent_bounces: [],
    queued: [],
    suppressed_recipients: [],
    ...result,
  },
})

const jsonResponse = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  })

describe('toCloudflareSendPayload', () => {
  it('maps nodemailer options to the REST schema', () => {
    expect(
      toCloudflareSendPayload({
        from: '"Mix Space" <noreply@x.com>',
        to: ['a@x.com', { name: 'B', address: 'b@x.com' }],
        cc: 'c@x.com',
        bcc: [{ name: 'D', address: 'd@x.com' }],
        replyTo: 'Owner <owner@x.com>',
        subject: 'Hi',
        html: '<p>hi</p>',
        text: 'hi',
        headers: { 'X-Case-ID': '1' },
      }),
    ).toEqual({
      from: { address: 'noreply@x.com', name: 'Mix Space' },
      to: ['a@x.com', 'b@x.com'],
      cc: ['c@x.com'],
      bcc: ['d@x.com'],
      reply_to: 'owner@x.com',
      subject: 'Hi',
      html: '<p>hi</p>',
      text: 'hi',
      headers: { 'X-Case-ID': '1' },
    })
  })

  it('accepts a bare sender and omits empty optional fields', () => {
    expect(
      toCloudflareSendPayload({
        from: 'noreply@x.com',
        to: 'a@x.com',
        subject: 'Hi',
        text: Buffer.from('plain'),
      }),
    ).toEqual({
      from: { address: 'noreply@x.com' },
      to: ['a@x.com'],
      subject: 'Hi',
      text: 'plain',
    })
  })

  it('rejects messages without sender, recipient or body', () => {
    expect(() =>
      toCloudflareSendPayload({ to: 'a@x.com', subject: 's', text: 't' }),
    ).toThrow(/sender/)
    expect(() =>
      toCloudflareSendPayload({ from: 'f@x.com', subject: 's', text: 't' }),
    ).toThrow(/recipient/)
    expect(() =>
      toCloudflareSendPayload({ from: 'f@x.com', to: 'a@x.com', subject: 's' }),
    ).toThrow(/body/)
  })
})

describe('createCloudflareMailClient', () => {
  const message = { from: 'f@x.com', to: 'a@x.com', subject: 's', text: 't' }

  it('posts to the account send endpoint with a bearer token', async () => {
    const fetchImpl = vi.fn(async () => jsonResponse(200, okBody()))
    const client = createCloudflareMailClient({
      accountId: 'acc',
      apiToken: 'tok',
      fetch: fetchImpl,
    })

    const result = await client.sendMail(message)

    expect(result).toMatchObject({ message_id: '<id@x.com>' })
    const [url, init] = fetchImpl.mock.calls[0] as unknown as [
      string,
      RequestInit,
    ]
    expect(url).toBe(
      'https://api.cloudflare.com/client/v4/accounts/acc/email/sending/send',
    )
    expect(init.method).toBe('POST')
    expect((init.headers as Record<string, string>).Authorization).toBe(
      'Bearer tok',
    )
    expect(JSON.parse(init.body as string)).toMatchObject({
      from: { address: 'f@x.com' },
      to: ['a@x.com'],
    })
  })

  it('throws with the Cloudflare error code and message on failure', async () => {
    const client = createCloudflareMailClient({
      accountId: 'acc',
      apiToken: 'tok',
      fetch: async () =>
        jsonResponse(403, {
          success: false,
          errors: [
            {
              code: 10204,
              message: 'email.sending.error.email.sender_not_configured',
            },
          ],
          messages: [],
          result: null,
        }),
    })

    await expect(client.sendMail(message)).rejects.toThrow(
      /403.*10204.*sender_not_configured/,
    )
  })

  it('throws on a non-JSON error response', async () => {
    const client = createCloudflareMailClient({
      accountId: 'acc',
      apiToken: 'tok',
      fetch: async () => new Response('bad gateway', { status: 502 }),
    })

    await expect(client.sendMail(message)).rejects.toThrow(/502/)
  })

  it('warns about bounced and suppressed recipients', async () => {
    const warn = vi.fn()
    const client = createCloudflareMailClient({
      accountId: 'acc',
      apiToken: 'tok',
      logger: { warn },
      fetch: async () =>
        jsonResponse(
          200,
          okBody({
            delivered: [],
            permanent_bounces: ['a@x.com'],
            suppressed_recipients: ['b@x.com'],
          }),
        ),
    })

    await client.sendMail(message)

    expect(warn).toHaveBeenCalledTimes(1)
    expect(warn.mock.calls[0][0]).toMatch(/a@x\.com.*b@x\.com/)
  })
})
