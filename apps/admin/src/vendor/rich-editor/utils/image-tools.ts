import type { ImageAspectRatio } from '~/api/ai-image'
import { generateImage, waitForImageTask } from '~/api/ai-image'

import type { CodeFunction } from './code-mode/functions'

const GENERATE_TOOL = 'generate_image'

const ASPECT_RATIOS: ImageAspectRatio[] = [
  '1:1',
  '2:3',
  '3:2',
  '3:4',
  '4:3',
  '9:16',
  '16:9',
]

interface BuildImageToolsOptions {
  refId?: string
  getDraftId?: () => string | undefined
  saveToWorkspace?: (url: string, name: string) => Promise<string>
}

function isImageAspectRatio(value: unknown): value is ImageAspectRatio {
  return (
    typeof value === 'string' && (ASPECT_RATIOS as string[]).includes(value)
  )
}

/** generate_image for code mode: returns the /embeds path of the saved image, or its URL. */
export function buildImageFunctions({
  refId,
  getDraftId,
  saveToWorkspace,
}: BuildImageToolsOptions = {}): CodeFunction[] {
  return [
    {
      name: GENERATE_TOOL,
      signature: `generate_image(prompt: string, options?: { aspectRatio?: ${ASPECT_RATIOS.map((ratio) => `'${ratio}'`).join(' | ')}; name?: string }): Promise<string>`,
      note: 'aspectRatio like 16:9; returns the src',
      // Generation takes tens of seconds; the workspace calls after it need not wait.
      concurrent: true,
      run: async ([prompt, options]) => {
        if (typeof prompt !== 'string' || !prompt.trim())
          throw new Error('prompt must be a non-empty string.')
        const { aspectRatio, name } = (options ?? {}) as {
          aspectRatio?: unknown
          name?: unknown
        }
        const { taskId } = await generateImage({
          aspectRatio: isImageAspectRatio(aspectRatio)
            ? aspectRatio
            : undefined,
          prompt: prompt.trim(),
          purpose: 'inline',
          refId,
          requestId: crypto.randomUUID(),
          ...(saveToWorkspace
            ? { assetKey: crypto.randomUUID(), draftId: getDraftId?.() }
            : {}),
        })
        const result = await waitForImageTask(taskId)
        if (!saveToWorkspace) return result.url
        return saveToWorkspace(
          result.url,
          typeof name === 'string' && name.trim() ? name.trim() : 'generated',
        )
      },
    },
  ]
}
