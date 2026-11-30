import { access, readFile, rm } from 'node:fs/promises'
import { join } from 'node:path'
import { Readable } from 'node:stream'

import { PayloadTooLargeException } from '@nestjs/common'
import { afterAll, describe, expect, it, vi } from 'vitest'

import { STATIC_FILE_DIR } from '~/constants/path.constant'
import { FileService } from '~/modules/file/file.service'

vi.mock('~/constants/path.constant', async () => {
  const { mkdtempSync } = await import('node:fs')
  const { tmpdir } = await import('node:os')
  const { join } = await import('node:path')
  const root = mkdtempSync(join(tmpdir(), 'mx-native-upload-'))
  return { STATIC_FILE_DIR: root, STATIC_FILE_TRASH_DIR: join(root, 'trash') }
})

describe('streamed local file writes', () => {
  const service = new FileService({} as any, {} as any)
  afterAll(async () => {
    await rm(STATIC_FILE_DIR, { recursive: true, force: true })
  })

  it('preserves upload errors and removes the partial file', async () => {
    const error = new PayloadTooLargeException(
      'Upload exceeds the configured limit',
    )
    const input = Readable.from(
      (async function* () {
        yield Buffer.from('partial video')
        throw error
      })(),
    )
    await expect(service.writeFile('video', 'partial.mp4', input)).rejects.toBe(
      error,
    )
    await expect(
      access(join(STATIC_FILE_DIR, 'video/partial.mp4')),
    ).rejects.toThrow()
  })

  it('leaves an existing file intact when a write is rejected', async () => {
    await service.writeFile(
      'video',
      'existing.mp4',
      Readable.from(['original']),
    )
    await expect(
      service.writeFile(
        'video',
        'existing.mp4',
        Readable.from(['replacement']),
      ),
    ).rejects.toHaveProperty('code', 'FILE_EXISTS')
    expect(
      await readFile(join(STATIC_FILE_DIR, 'video/existing.mp4'), 'utf8'),
    ).toBe('original')
  })
})
