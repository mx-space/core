import { describe, expect, it, vi } from 'vitest'

const loaded = new Set<string>()

vi.mock('loro-crdt', async (importOriginal) => {
  loaded.add('loro-crdt')
  return importOriginal()
})

vi.mock('sharp', async (importOriginal) => {
  loaded.add('sharp')
  return importOriginal()
})

const ONE_PIXEL_PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64',
)

describe('heavy dependencies stay out of the boot graph', () => {
  it('loads loro-crdt only when a CRDT document is needed', async () => {
    await import('~/modules/draft/draft-crdt.service')
    await import('~/modules/draft/draft-cleanup.service')
    await import('~/modules/draft/draft-crdt.fields')
    await import('~/modules/content-usage/content-usage.repository')
    expect(loaded.has('loro-crdt')).toBe(false)

    const { loadCrdtRuntime } =
      await import('~/modules/draft/draft-crdt.loader')
    const crdt = await loadCrdtRuntime()
    expect(crdt.readDocContent(crdt.createDocument())).toBeDefined()
    expect(loaded.has('loro-crdt')).toBe(true)
  })

  it('loads sharp only when an image is processed', async () => {
    const { MediaProcessingService } =
      await import('~/processors/helper/helper.media-processing.service')
    await import('~/processors/helper/helper.image.service')
    await import('~/modules/ai/ai-agent/ai-agent-images')
    await import('~/modules/ai/ai-image/vertex-image-api')
    expect(loaded.has('sharp')).toBe(false)

    const { generateDefaultConfig } =
      await import('~/modules/configs/configs.default')
    const service = new MediaProcessingService({
      get: async () => ({
        ...generateDefaultConfig().mediaProcessingOptions,
        imageToWebp: true,
      }),
    } as any)
    const output = await service.processImage(ONE_PIXEL_PNG, 'pixel.png')
    expect(output?.contentType).toBe('image/webp')
    expect(loaded.has('sharp')).toBe(true)
  })
})
