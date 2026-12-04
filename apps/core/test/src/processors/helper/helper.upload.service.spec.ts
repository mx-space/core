import { Readable } from 'node:stream'
import type { NodeRequest } from '@nestjs/platform-node'
import { describe, expect, it } from 'vitest'

import { UploadService } from '~/processors/helper/helper.upload.service'

function request(parts: string[]) {
  const payload = parts.join('') + '--boundary--\r\n'
  return Object.assign(Readable.from([Buffer.from(payload)]), {
    headers: { 'content-type': 'multipart/form-data; boundary=boundary' },
  }) as unknown as NodeRequest
}
function part(contents: string, field = 'file') {
  return `--boundary\r\nContent-Disposition: form-data; name="${field}"; filename="视频.txt"\r\nContent-Type: text/plain\r\n\r\n${contents}\r\n`
}
async function read(stream: Readable) {
  const chunks: Buffer[] = []
  for await (const chunk of stream) chunks.push(Buffer.from(chunk))
  return Buffer.concat(chunks).toString()
}

describe('streaming multipart uploads', () => {
  const service = new UploadService()
  it('streams the original filename and bytes at the exact limit', async () => {
    const file = await service.getAndValidMultipartField(
      request([part('abc')]),
      { maxFileSize: 3 },
    )
    expect(file.filename).toBe('视频.txt')
    expect(await read(file.file)).toBe('abc')
  })
  it('rejects an oversized file rather than silently uploading truncated bytes', async () => {
    const file = await service.getAndValidMultipartField(
      request([part('abcd')]),
      { maxFileSize: 3 },
    )
    await expect(read(file.file)).rejects.toMatchObject({ status: 413 })
  })
  it('retains the default 6 MiB limit', async () => {
    const file = await service.getAndValidMultipartField(
      request([part('x'.repeat(6 * 1024 * 1024 + 1))]),
    )
    await expect(read(file.file)).rejects.toMatchObject({ status: 413 })
  })
  it('rejects a different file field', async () => {
    await expect(
      service.getAndValidMultipartField(request([part('abc', 'avatar')])),
    ).rejects.toThrow('The field name must be "file"')
  })
  it('rejects an extra file even after the first file has been consumed', async () => {
    const file = await service.getAndValidMultipartField(
      request([part('abc'), part('def')]),
    )
    await expect(read(file.file)).rejects.toMatchObject({ status: 400 })
  })
  it('rejects multipart requests containing no file', async () => {
    await expect(
      service.getAndValidMultipartField(request([])),
    ).rejects.toThrow('Only file uploads are accepted!')
  })
})
