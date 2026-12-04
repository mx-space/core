import { Body, Controller, Get, Param, Post, Req } from '@nestjs/common'
import type { NestNodeApplication, NodeRequest } from '@nestjs/platform-node'
import { Test } from '@nestjs/testing'

import { createHttpAdapter } from '~/common/adapters/node.adapter'
import { WithHttpRouteOptions } from '~/common/decorators/http-route-options.decorator'
import { AppExceptionFilter } from '~/common/filters/app-exception.filter'
import { allowAllCors } from '~/utils/cors.util'

@Controller('transport')
class TransportController {
  @Post('echo/:id')
  @WithHttpRouteOptions({ bodyLimit: 16 })
  echo(@Param('id') id: string, @Body() body: unknown) {
    return { id, body }
  }

  @Post('large')
  large(@Body() body: unknown) {
    return body
  }

  @Post('signed')
  @WithHttpRouteOptions({ rawBody: true, bodyLimit: 64 })
  signed(@Req() request: NodeRequest) {
    return { raw: request.rawBody?.toString(), body: request.body }
  }

  @Get('ip')
  ip(@Req() request: NodeRequest) {
    return { ip: request.ip }
  }

  @Post('signed-form')
  @WithHttpRouteOptions({ rawBody: true, bodyLimit: 256 })
  signedForm(@Req() request: NodeRequest) {
    return { raw: request.rawBody?.toString() }
  }

  @Get('origin')
  origin(@Req() request: NodeRequest) {
    return { origin: request.headers.origin }
  }
}

describe('native HTTP transport contracts', () => {
  let app: NestNodeApplication

  beforeAll(async () => {
    const module = await Test.createTestingModule({
      controllers: [TransportController],
    }).compile()
    app = module.createNestApplication<NestNodeApplication>(createHttpAdapter())
    app.useGlobalFilters(new AppExceptionFilter())
    app.enableCors(allowAllCors)
    // A terminating raw Node handler models Better Auth's stream ownership.
    app.use('/auth/raw', async (request: NodeRequest, response: any) => {
      const chunks: Buffer[] = []
      for await (const chunk of request) chunks.push(Buffer.from(chunk))
      response.json({
        bytes: Buffer.concat(chunks).length,
        parsed: request.body !== undefined,
        url: request.originalUrl,
      })
    })
    await app.init()
  })
  afterAll(async () => {
    await app?.close()
  })

  it.each([
    '/transport/echo/abc',
    '/transport/echo/abc/',
    '/%74ransport/echo/abc',
  ])('applies the selected route limit to %s', async (url) => {
    const allowed = await app.inject({
      method: 'POST',
      url,
      payload: '{"v":"12345678"}',
      headers: { 'content-type': 'application/json' },
    })
    expect(allowed.statusCode).toBe(201)
    expect(allowed.json()).toEqual({ id: 'abc', body: { v: '12345678' } })
    const denied = await app.inject({
      method: 'POST',
      url,
      payload: '{"v":"123456789"}',
      headers: { 'content-type': 'application/json' },
    })
    expect(denied.statusCode).toBe(413)
    expect(denied.json()).toHaveProperty('error')
  })

  it('keeps the ordinary 1 MiB limit rather than the native 100 KiB default', async () => {
    const response = await app.inject({
      method: 'POST',
      url: '/transport/large',
      payload: { text: 'a'.repeat(120_000) },
    })
    expect(response.statusCode).toBe(201)
    expect(response.json().text).toHaveLength(120_000)
  })

  it.each([
    'application/x-www-form-urlencoded',
    'application/problem+json',
    'application/custom',
  ])('retains the unsupported media boundary for %s', async (type) => {
    const response = await app.inject({
      method: 'POST',
      url: '/transport/large',
      payload: 'x=1',
      headers: { 'content-type': type },
    })
    expect(response.statusCode).toBe(415)
  })

  it('rejects bytes sent without a content type', async () => {
    const response = await app.inject({
      method: 'POST',
      url: '/transport/large',
      payload: Buffer.from('abc'),
    })
    expect(response.statusCode).toBe(415)
  })

  it('preserves Fastify literal-body handling without transparently inflating content', async () => {
    const response = await app.inject({
      method: 'POST',
      url: '/transport/echo/plain',
      payload: 'abc',
      headers: { 'content-type': 'text/plain', 'content-encoding': 'gzip' },
    })
    expect(response.statusCode).toBe(201)
    expect(response.json()).toEqual({ id: 'plain', body: 'abc' })
  })

  it('keeps exact webhook bytes separately from parsed JSON', async () => {
    const payload = '{ "event": "ok" }\n'
    const response = await app.inject({
      method: 'POST',
      url: '/transport/signed',
      payload,
      headers: { 'content-type': 'application/json' },
    })
    expect(response.statusCode).toBe(201)
    expect(response.json()).toEqual({ raw: payload, body: { event: 'ok' } })
  })

  it('preserves the dedicated webhook overflow code', async () => {
    const response = await app.inject({
      method: 'POST',
      url: '/transport/signed',
      payload: 'x'.repeat(65),
      headers: { 'content-type': 'text/plain' },
    })
    expect(response.statusCode).toBe(413)
    expect(response.json().error.code).toBe('PAYLOAD_TOO_LARGE')
  })

  it('captures multipart webhook bytes as well', async () => {
    const payload =
      '--b\r\nContent-Disposition: form-data; name="event"\r\n\r\nabc\r\n--b--\r\n'
    const response = await app.inject({
      method: 'POST',
      url: '/transport/signed-form',
      payload,
      headers: { 'content-type': 'multipart/form-data; boundary=b' },
    })
    expect(response.statusCode).toBe(201)
    expect(response.json()).toEqual({ raw: payload })
  })

  it('keeps binary content as a Buffer and accepts JSON scalars', async () => {
    const binary = await app.inject({
      method: 'POST',
      url: '/transport/echo/bin',
      payload: Buffer.from([0, 255, 7]),
      headers: { 'content-type': 'application/octet-stream' },
    })
    expect(binary.json()).toEqual({
      id: 'bin',
      body: { type: 'Buffer', data: [0, 255, 7] },
    })
    const scalar = await app.inject({
      method: 'POST',
      url: '/transport/echo/id',
      payload: '42',
      headers: { 'content-type': 'application/json' },
    })
    expect(scalar.json()).toEqual({ id: 'id', body: 42 })
  })

  it('leaves raw authentication streams unparsed and unbounded by business limits', async () => {
    const response = await app.inject({
      method: 'POST',
      url: '/auth/raw',
      payload: 'x'.repeat(1_048_577),
      headers: { 'content-type': 'application/custom-auth' },
    })
    expect(response.statusCode).toBe(200)
    expect(response.json()).toEqual({
      bytes: 1_048_577,
      parsed: false,
      url: '/auth/raw',
    })
  })

  it.each([[{ host: 'example.test' }], [{ origin: 'https://reader.example' }]])(
    'varies on Origin exactly once for %j',
    async (headers) => {
      const response = await app.inject({
        method: 'GET',
        url: '/transport/origin',
        headers,
      })
      const vary = String(response.headers.vary ?? '')
        .split(',')
        .map((token) => token.trim().toLowerCase())
      expect(vary.filter((token) => token === 'origin')).toHaveLength(1)
    },
  )

  it('runs CORS before the missing Origin fallback and trusts only the configured proxy tail', async () => {
    const response = await app.inject({
      method: 'GET',
      url: '/transport/origin',
      headers: { host: 'example.test' },
    })
    expect(response.headers['access-control-allow-origin']).toBeUndefined()
    expect(response.json()).toEqual({ origin: 'example.test' })
    const ip = await app.inject({
      method: 'GET',
      url: '/transport/ip',
      remoteAddress: '127.0.0.1',
      headers: { 'x-forwarded-for': '198.51.100.1, 203.0.113.8' },
    })
    expect(ip.json()).toEqual({ ip: '203.0.113.8' })
  })
})
