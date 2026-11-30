import { request as httpRequest } from 'node:http'
import type { AddressInfo } from 'node:net'

import { Body, Controller, Get, Post, Req, Res } from '@nestjs/common'
import type {
  NestNodeApplication,
  NodeRequest,
  NodeResponse,
} from '@nestjs/platform-node'
import { Test } from '@nestjs/testing'
import { Observable } from 'rxjs'

import { createHttpAdapter } from '~/common/adapters/node.adapter'
import { WithHttpRouteOptions } from '~/common/decorators/http-route-options.decorator'
import { AppExceptionFilter } from '~/common/filters/app-exception.filter'
import { UploadService } from '~/processors/helper/helper.upload.service'
import { applyNdjsonHeaders, subscribeNdjson } from '~/utils/ndjson.util'
import { endSse, initSse, sendSseEvent } from '~/utils/sse.util'

function deferred() {
  let resolve!: () => void
  const promise = new Promise<void>((done) => {
    resolve = done
  })
  return { promise, resolve }
}
let firstUploadChunk = deferred()
let ndjsonClosed = deferred()

@Controller('socket')
class SocketController {
  @Get('ping')
  ping() {
    return 'pong'
  }
  @Get('sse')
  sse(@Req() request: NodeRequest, @Res() response: NodeResponse) {
    initSse(response, request)
    sendSseEvent(response, 'token', 'hello')
    sendSseEvent(response, 'done', undefined)
    endSse(response)
  }

  @Get('ndjson')
  ndjson(@Req() request: NodeRequest, @Res() response: NodeResponse) {
    applyNdjsonHeaders(response, request)
    return subscribeNdjson(
      response,
      new Observable((subscriber) => {
        subscriber.next({ id: 'one' })
        return () => ndjsonClosed.resolve()
      }),
    )
  }

  @Post('tiny')
  @WithHttpRouteOptions({ bodyLimit: 5 })
  tiny(@Body() body: Buffer) {
    return { bytes: body.length }
  }

  @Post('upload')
  async upload(@Req() request: NodeRequest) {
    const upload = await new UploadService().getAndValidMultipartField(request)
    let bytes = 0
    for await (const chunk of upload.file) {
      bytes += chunk.length
      firstUploadChunk.resolve()
    }
    return { bytes }
  }
}

describe('native transport over real sockets', () => {
  let app: NestNodeApplication
  let baseUrl: string
  beforeAll(async () => {
    const module = await Test.createTestingModule({
      controllers: [SocketController],
    }).compile()
    app = module.createNestApplication<NestNodeApplication>(createHttpAdapter())
    app.useGlobalFilters(new AppExceptionFilter())
    await app.listen(0, '127.0.0.1')
    baseUrl = `http://127.0.0.1:${(app.getHttpServer().address() as AddressInfo).port}`
  })
  afterAll(async () => {
    await app?.close()
  })

  it('serves byte-identical SSE with the retained keep-alive timeout', async () => {
    const response = await fetch(`${baseUrl}/socket/sse`)
    expect(response.headers.get('content-type')).toBe('text/event-stream')
    expect(response.headers.get('connection')).toBe('keep-alive')
    expect(await response.text()).toBe(
      'event: token\ndata: hello\n\nevent: done\n\n',
    )
    const ordinary = await fetch(`${baseUrl}/socket/ping`)
    expect(ordinary.headers.get('keep-alive')).toContain('timeout=72')
    await ordinary.text()
  })

  it('unsubscribes NDJSON producers when a real client disconnects', async () => {
    ndjsonClosed = deferred()
    const response = await fetch(`${baseUrl}/socket/ndjson`)
    const reader = response.body!.getReader()
    const first = await reader.read()
    expect(new TextDecoder().decode(first.value)).toBe('{"id":"one"}\n')
    await reader.cancel()
    await ndjsonClosed.promise
  })

  it('rejects a chunked request before the client sends EOF', async () => {
    let client!: ReturnType<typeof httpRequest>
    const pending = new Promise<{
      status: number | undefined
      body: string
    }>((resolve, reject) => {
      const request = httpRequest(
        `${baseUrl}/socket/tiny`,
        {
          method: 'POST',
          headers: { 'content-type': 'application/octet-stream' },
        },
        (response) => {
          const chunks: Buffer[] = []
          response.on('data', (chunk) => chunks.push(chunk))
          response.on('end', () =>
            resolve({
              status: response.statusCode,
              body: Buffer.concat(chunks).toString(),
            }),
          )
        },
      )
      request.on('error', reject)
      client = request
      request.write(Buffer.from([1, 2, 3]))
      request.write(Buffer.from([4, 5, 6]))
    })
    let timer!: ReturnType<typeof setTimeout>
    const response = await Promise.race([
      pending,
      new Promise<never>((_resolve, reject) => {
        timer = setTimeout(
          () => reject(new Error('413 was withheld until client EOF')),
          1000,
        )
      }),
    ]).finally(() => {
      clearTimeout(timer)
      client.end()
    })
    expect(response.status).toBe(413)
    expect(JSON.parse(response.body)).toHaveProperty('error')
  })

  it('passes file bytes to the consumer before the client completes its upload', async () => {
    firstUploadChunk = deferred()
    let completed = false
    let sendFooter!: () => void
    const result = new Promise<number>((resolve, reject) => {
      const request = httpRequest(
        `${baseUrl}/socket/upload`,
        {
          method: 'POST',
          headers: { 'content-type': 'multipart/form-data; boundary=b' },
        },
        (response) => {
          response.resume()
          response.on('end', () => {
            completed = true
            resolve(response.statusCode!)
          })
        },
      )
      request.on('error', reject)
      request.write(
        '--b\r\nContent-Disposition: form-data; name="file"; filename="video.mp4"\r\nContent-Type: video/mp4\r\n\r\nabc',
      )
      sendFooter = () => request.end('\r\n--b--\r\n')
    })
    try {
      await firstUploadChunk.promise
      expect(completed).toBe(false)
    } finally {
      sendFooter()
    }
    expect(await result).toBe(201)
  })

  it('applies multipart file limits independently of the ordinary JSON body cap', async () => {
    const form = new FormData()
    form.append(
      'file',
      new Blob([new Uint8Array(2 * 1024 * 1024)]),
      'video.mp4',
    )
    const response = await fetch(`${baseUrl}/socket/upload`, {
      method: 'POST',
      body: form,
    })
    expect(response.status).toBe(201)
    expect(await response.json()).toEqual({ bytes: 2 * 1024 * 1024 })
  })
})
