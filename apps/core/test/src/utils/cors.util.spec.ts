import { createHttpAdapter } from '~/common/adapters/node.adapter'
import { Controller, Get, Module } from '@nestjs/common'
import { NestFactory } from '@nestjs/core'
import { type NestNodeApplication } from '@nestjs/platform-node'
import { afterEach, describe, expect, it } from 'vitest'

import { allowAllCors } from '~/utils/cors.util'

@Controller()
class PingController {
  @Get('ping')
  ping() {
    return 'pong'
  }
}

@Module({ controllers: [PingController] })
class PingModule {}

describe('allowAllCors', () => {
  let app: NestNodeApplication | undefined

  const boot = async () => {
    app = await NestFactory.create<NestNodeApplication>(
      PingModule,
      createHttpAdapter(),
      { logger: false },
    )
    app.enableCors(allowAllCors)
    await app.init()

    return app
  }

  afterEach(async () => {
    await app?.close()
    app = undefined
  })

  it('serves a request that carries no Origin header', async () => {
    const server = await boot()

    const response = await server.inject({ method: 'GET', url: '/ping' })

    expect(response.statusCode).toBe(200)
    expect(response.headers['access-control-allow-origin']).toBeUndefined()
  })

  it('echoes the Origin of a cross-site request', async () => {
    const server = await boot()

    const response = await server.inject({
      method: 'GET',
      url: '/ping',
      headers: { origin: 'http://localhost:9528' },
    })

    expect(response.headers['access-control-allow-origin']).toBe(
      'http://localhost:9528',
    )
  })
})
