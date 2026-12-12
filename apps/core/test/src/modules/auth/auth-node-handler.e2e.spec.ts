import type { NestNodeApplication } from '@nestjs/platform-node'
import { Test } from '@nestjs/testing'
import { toNodeHandler } from 'better-auth/node'

import { createHttpAdapter } from '~/common/adapters/node.adapter'
import {
  AUTH_CLIENT_IP_HEADER,
  createAuthNodeRequest,
} from '~/modules/auth/auth-node-request'

describe('Better Auth native request handoff', () => {
  let app: NestNodeApplication
  beforeAll(async () => {
    const module = await Test.createTestingModule({}).compile()
    app = module.createNestApplication<NestNodeApplication>(createHttpAdapter())
    const handler = toNodeHandler({
      handler: async (request: Request) =>
        Response.json({
          url: request.url,
          body: await request.text(),
          clientIp: request.headers.get(AUTH_CLIENT_IP_HEADER),
        }),
    })
    app.use('/auth/*auth', (request: any, response: any) =>
      handler(createAuthNodeRequest(request, true), response),
    )
    await app.init()
  })
  afterAll(async () => {
    await app?.close()
  })

  it.each([
    '/auth/callback/example?code=auth-code&state=a%2Bb',
    '/auth/get-session/?marker=sample',
  ])(
    'preserves original paths and query strings through real toNodeHandler: %s',
    async (url) => {
      const response = await app.inject({
        method: 'GET',
        url,
        headers: { host: 'example.test' },
      })
      expect(response.statusCode).toBe(200)
      expect(response.json().url).toBe(`https://example.test${url}`)
    },
  )

  it('passes an unparsed authentication POST and its query through the bridge', async () => {
    const payload = '{ "username": "owner", "password": "test-only" }'
    const response = await app.inject({
      method: 'POST',
      url: '/auth/sign-in/username?redirect=%2Fadmin',
      payload,
      headers: { host: 'example.test', 'content-type': 'application/json' },
    })
    expect(response.statusCode).toBe(200)
    expect(response.json()).toMatchObject({
      url: 'https://example.test/auth/sign-in/username?redirect=%2Fadmin',
      body: payload,
    })
  })

  it('replaces a client-supplied IP header with the proxy-resolved client IP', async () => {
    const response = await app.inject({
      method: 'POST',
      url: '/auth/sign-in/email',
      payload: '{}',
      remoteAddress: '10.0.0.2',
      headers: {
        host: 'example.test',
        'content-type': 'application/json',
        'x-forwarded-for': '203.0.113.7',
        [AUTH_CLIENT_IP_HEADER]: '198.51.100.1',
      },
    })
    expect(response.statusCode).toBe(200)
    expect(response.json().clientIp).toBe('203.0.113.7')
  })
})
