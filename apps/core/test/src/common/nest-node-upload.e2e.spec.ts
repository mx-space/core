import { createHttpAdapter } from '~/common/adapters/node.adapter'
import type { BufferedUpload } from '~/types/upload'
import {
  BadRequestException,
  Controller,
  Cookies,
  Get,
  Module,
  Post,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common'
import {
  FileInterceptor,
  type NestNodeApplication,
} from '@nestjs/platform-node'
import { Test } from '@nestjs/testing'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { AppErrorCode, createAppException } from '~/common/errors'
import { ZipUploadInterceptor } from '~/common/interceptors/zip-upload.interceptor'
import { requiredFilePipe } from '~/common/pipes/required-file.pipe'

@Controller('upload-probe')
class UploadProbeController {
  @Post()
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: 4 } }))
  upload(@UploadedFile() file?: BufferedUpload) {
    if (!file) throw new BadRequestException('File required')
    return {
      name: file.originalname,
      size: file.size,
      contents: file.buffer?.toString(),
    }
  }

  @Post('zip')
  @UseInterceptors(
    ZipUploadInterceptor((got) =>
      createAppException(AppErrorCode.MIME_ZIP_REQUIRED, { got }),
    ),
  )
  zip(@UploadedFile(requiredFilePipe) file: BufferedUpload) {
    return { size: file.size }
  }

  @Get('cookie')
  cookie(@Cookies('session') session?: string) {
    return { session }
  }
}

@Module({ controllers: [UploadProbeController] })
class UploadProbeModule {}

function multipart(field: string, value: string, contentType = 'text/plain') {
  return `--boundary\r\nContent-Disposition: form-data; name="${field}"; filename="test.txt"\r\nContent-Type: ${contentType}\r\n\r\n${value}\r\n--boundary--\r\n`
}

describe('Native upload and cookie integration', () => {
  let app: NestNodeApplication

  beforeAll(async () => {
    const adapter = createHttpAdapter()
    const moduleRef = await Test.createTestingModule({
      imports: [UploadProbeModule],
    }).compile()
    app = moduleRef.createNestApplication<NestNodeApplication>(adapter)
    await app.init()
  })

  afterAll(async () => {
    await app?.close()
  })

  it.each(['abc', 'abcd'])(
    'accepts a buffered file through the inclusive route limit: %s',
    async (contents) => {
      const response = await app.inject({
        method: 'POST',
        url: '/upload-probe',
        headers: { 'content-type': 'multipart/form-data; boundary=boundary' },
        payload: multipart('file', contents),
      })

      expect(response.statusCode).toBe(201)
      expect(response.json()).toEqual({
        name: 'test.txt',
        size: contents.length,
        contents,
      })
    },
  )

  it('rejects an unexpected field and a file above the route limit', async () => {
    const headers = { 'content-type': 'multipart/form-data; boundary=boundary' }
    const wrongField = await app.inject({
      method: 'POST',
      url: '/upload-probe',
      headers,
      payload: multipart('avatar', 'abc'),
    })
    const tooLarge = await app.inject({
      method: 'POST',
      url: '/upload-probe',
      headers,
      payload: multipart('file', 'abcde'),
    })

    expect(wrongField.statusCode).toBe(400)
    expect(tooLarge.statusCode).toBe(413)
  })

  it('accepts zip archives only and requires a file', async () => {
    const headers = { 'content-type': 'multipart/form-data; boundary=boundary' }
    const inject = (payload: string) =>
      app.inject({ method: 'POST', url: '/upload-probe/zip', headers, payload })

    const zip = await inject(multipart('file', 'PK', 'application/zip'))
    const text = await inject(multipart('file', 'PK'))
    const missing = await inject(
      `--boundary\r\nContent-Disposition: form-data; name="note"\r\n\r\nx\r\n--boundary--\r\n`,
    )

    expect(zip.statusCode).toBe(201)
    expect(text.statusCode).toBe(422)
    expect(missing.statusCode).toBe(400)
    expect(missing.body).toContain(AppErrorCode.FILE_REQUIRED)
  })

  it('reads a cookie without extra middleware', async () => {
    const response = await app.inject({
      method: 'GET',
      url: '/upload-probe/cookie',
      headers: { cookie: 'session=abc' },
    })

    expect(response.statusCode).toBe(200)
    expect(response.json()).toEqual({ session: 'abc' })
  })
})
