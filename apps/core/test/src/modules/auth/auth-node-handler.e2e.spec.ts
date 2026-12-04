import type { NestNodeApplication } from '@nestjs/platform-node'
import { Test } from '@nestjs/testing'
import { toNodeHandler } from 'better-auth/node'

import { createHttpAdapter } from '~/common/adapters/node.adapter'
import { createAuthNodeRequest } from '~/modules/auth/auth-node-request'

describe('Better Auth native request handoff', () => {
  let app: NestNodeApplication
  beforeAll(async () => {
    const module = await Test.createTestingModule({}).compile()
    app = module.createNestApplication<NestNodeApplication>(createHttpAdapter())
    const handler = toNodeHandler({
      handler: async (request: Request) =>
        Response.json({ url: request.url, body: await request.text() }),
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
    expect(response.json()).toEqual({
      url: 'https://example.test/auth/sign-in/username?redirect=%2Fadmin',
      body: payload,
    })
  })
})
