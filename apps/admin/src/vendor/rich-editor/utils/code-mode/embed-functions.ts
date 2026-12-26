import { EMBEDS_DIR, type EmbedMount } from '../document-code/embed-mount'
import type { DocumentSession } from './document-workspace'
import type { CodeFunction } from './functions'

const SPACE = 'embeds'

const pathOf = (value: unknown) => {
  if (typeof value !== 'string' || !value.trim())
    throw new Error('path must be a string.')
  const path = value.startsWith('/') ? value : `${EMBEDS_DIR}/${value}`
  if (!path.startsWith(`${EMBEDS_DIR}/`))
    throw new Error(`${path} is not under ${EMBEDS_DIR}/.`)
  return path
}

const writable = (session: DocumentSession, path: string) => {
  if (!session.files.isWritable(path)) {
    throw new Error(
      `${path} is read-only. Copy it to a new name and point a new block at the copy.`,
    )
  }
}

/** embeds.*: drawings, components and images stored on this site, as files the document refers to by path. */
export function createEmbedFunctions(options: {
  session: () => Promise<DocumentSession>
  embeds?: EmbedMount
}): CodeFunction[] {
  return [
    {
      name: `${SPACE}.list`,
      signature: 'list(): Promise<string[]>',
      run: async () => (await options.session()).files.list(`${EMBEDS_DIR}/`),
    },
    {
      name: `${SPACE}.read`,
      signature: 'read(path: string): Promise<string>',
      run: async ([path]) => (await options.session()).files.read(pathOf(path)),
    },
    {
      name: `${SPACE}.write`,
      signature: 'write(path: string, text: string)',
      note: 'uploads a new version',
      run: async ([path, text]) => {
        const session = await options.session()
        const target = pathOf(path)
        if (typeof text !== 'string') throw new Error('text must be a string.')
        writable(session, target)
        session.files.write(target, text)
      },
    },
    {
      name: `${SPACE}.edit`,
      signature: 'edit(path: string, old: string, next: string)',
      run: async ([path, old, replacement]) => {
        const session = await options.session()
        const target = pathOf(path)
        writable(session, target)
        if (typeof old !== 'string' || !old)
          throw new Error('old must be a non-empty string.')
        if (typeof replacement !== 'string')
          throw new Error('replacement must be a string.')
        const source = session.files.read(target)
        const count = source.split(old).length - 1
        if (count === 0) throw new Error(`old was not found in ${target}.`)
        if (count > 1)
          throw new Error(
            `old appears ${count} times in ${target}; include more context.`,
          )
        session.files.write(
          target,
          source.replace(old, () => replacement),
        )
      },
    },
    {
      name: `${SPACE}.copy`,
      signature: 'copy(from: string, to: string)',
      run: async ([from, to]) => {
        const session = await options.session()
        const target = pathOf(to)
        if (session.files.has(target))
          throw new Error(`${target} already exists.`)
        session.files.write(target, session.files.read(pathOf(from)))
      },
    },
    {
      name: `${SPACE}.view`,
      signature: 'view(path: string)',
      note: 'shows you the image',
      run: async ([path], context) => {
        await options.session()
        const target = pathOf(path)
        const image = options.embeds?.imageOf(target)
        if (!image)
          throw new Error(`${target} is not an image under ${EMBEDS_DIR}/.`)
        if (!context.addImage(image))
          throw new Error(
            'One script shows at most 8 images; view the rest in another script.',
          )
      },
    },
  ]
}
