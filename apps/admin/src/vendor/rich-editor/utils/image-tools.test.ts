// @vitest-environment node

import { describe, expect, it, vi } from 'vitest'

import { buildImageFunctions } from './image-tools'

const generateImage = vi.fn()
const waitForImageTask = vi.fn()

vi.mock('~/api/ai-image', () => ({
  generateImage: (...args: unknown[]) => generateImage(...args),
  waitForImageTask: (...args: unknown[]) => waitForImageTask(...args),
}))

const context = { addImage: () => true }

describe('buildImageFunctions', () => {
  it('rejects a missing prompt without calling the API', async () => {
    const [generate] = buildImageFunctions()

    await expect(generate.run([], context)).rejects.toThrow(/prompt/)
    expect(generateImage).not.toHaveBeenCalled()
  })

  it('generates a fresh requestId per call and returns the image URL', async () => {
    generateImage.mockResolvedValueOnce({ created: true, taskId: 'task-1' })
    waitForImageTask.mockResolvedValueOnce({
      completedAt: 1,
      url: 'https://example.com/a.png',
    })

    const [generate] = buildImageFunctions({ refId: 'post-1' })
    const result = await generate.run(
      ['a cat', { aspectRatio: '1:1' }],
      context,
    )

    expect(generateImage).toHaveBeenCalledWith(
      expect.objectContaining({
        aspectRatio: '1:1',
        prompt: 'a cat',
        purpose: 'inline',
        refId: 'post-1',
        requestId: expect.any(String),
      }),
    )
    expect(waitForImageTask).toHaveBeenCalledWith('task-1')
    expect(String(result)).toContain('https://example.com/a.png')

    generateImage.mockResolvedValueOnce({ created: true, taskId: 'task-2' })
    waitForImageTask.mockResolvedValueOnce({
      completedAt: 2,
      url: 'https://example.com/b.png',
    })
    await generate.run(['a dog'], context)

    const firstRequestId = generateImage.mock.calls[0][0].requestId
    const secondRequestId = generateImage.mock.calls[1][0].requestId
    expect(secondRequestId).not.toBe(firstRequestId)
  })

  it('throws into the script when generation fails', async () => {
    generateImage.mockRejectedValueOnce(new Error('provider unavailable'))

    const [generate] = buildImageFunctions()
    await expect(generate.run(['a cat'], context)).rejects.toThrow(
      'provider unavailable',
    )
  })
})
