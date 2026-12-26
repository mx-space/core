import {
  deserializeMxLitexmlToLexical,
  serializeMxLexicalToLitexml,
} from '@mx-space/editor'
import type { SerializedEditorState, SerializedLexicalNode } from 'lexical'
import { vi } from 'vitest'

import { getWriteAgentMetaSchema } from '~/features/write/components/agent-meta-fields'
import {
  createEmbedMount,
  type EmbedMount,
} from '~/vendor/rich-editor/utils/document-code/embed-mount'
import { buildSelectionXml } from '~/vendor/rich-editor/utils/document-code/selection-xml'
import type { MetaFieldsSchema } from '~/vendor/rich-editor/utils/meta-tools'

import {
  type AgentArticleSource,
  createAgentServerTools,
} from '../../core/src/modules/ai/ai-agent/ai-agent-server-tools'

export const OWN_STORAGE = 'https://cdn.eval.test'

export interface EvalArticle {
  type: 'post' | 'note' | 'page'
  id: string
  title: string
  createdAt: string
  snippet: string
  text: string
}

export interface EvalDocumentSpec {
  /** Body blocks without the <doc> wrapper; every block carries an id. */
  xml: string
  selection?: string[]
  shared?: boolean
  meta?: Record<string, unknown>
  /** Files on the site's own storage, by URL, for embeds. */
  remote?: Record<string, string>
  articles?: EvalArticle[]
}

type BlockNode = SerializedLexicalNode & { $?: { blockId?: string } }

/** A document the way the write agent sees it: an editor state the agent applies to, meta fields, embeds and site articles. */
export interface EvalDocument {
  base: SerializedEditorState
  state: SerializedEditorState
  shared: boolean
  meta: Record<string, unknown>
  metaSchema: MetaFieldsSchema
  selectionXml: string
  embeds?: EmbedMount
  uploads: { path: string; content: string; url: string }[]
  serverTools: ReturnType<typeof createAgentServerTools>
  apply: (target: SerializedEditorState) => void
}

export function parseDocument(xml: string): SerializedEditorState {
  return deserializeMxLitexmlToLexical(`<doc>${xml}</doc>`)
}

export function documentXml(state: SerializedEditorState) {
  return serializeMxLexicalToLitexml(state, { compact: false })
}

export function blocksOf(state: SerializedEditorState): BlockNode[] {
  return (state.root.children ?? []) as BlockNode[]
}

export function blockXml(node: SerializedLexicalNode) {
  return serializeMxLexicalToLitexml(
    {
      root: {
        type: 'root',
        version: 1,
        children: [node],
        direction: null,
        format: '',
        indent: 0,
      },
    } as SerializedEditorState,
    { compact: true },
  )
}

export function createEvalDocument(spec: EvalDocumentSpec): EvalDocument {
  const base = parseDocument(spec.xml)
  const uploads: EvalDocument['uploads'] = []
  const remote = new Map(Object.entries(spec.remote ?? {}))
  const embeds = spec.remote
    ? createEmbedMount({
        isOwnUrl: (url) => url.startsWith(OWN_STORAGE),
        fetchText: async (url) => {
          const text = remote.get(url)
          if (text === undefined) throw new Error(`404 ${url}`)
          return text
        },
        applyDelta: vi.fn(async (value: any, delta: any) => ({
          ...value,
          ...delta,
        })),
        upload: async (file) => {
          const url = `${OWN_STORAGE}/versions/upload-${uploads.length + 1}`
          uploads.push({ path: file.path, content: file.content, url })
          remote.set(url, file.content)
          return url
        },
        canUpload: () => true,
        getCurrentRef: () => null,
        createAssetKey: () => `asset-${uploads.length + 1}`,
      })
    : undefined
  const articles = spec.articles ?? []
  const source: AgentArticleSource = {
    search: async ({ keyword, limit }) =>
      articles
        .filter((article) =>
          keyword
            .toLowerCase()
            .split(/\s+/)
            .some((word) =>
              `${article.title} ${article.text}`.toLowerCase().includes(word),
            ),
        )
        .slice(0, limit)
        .map(({ text: _, ...hit }) => hit),
    load: async (type, id) => {
      const article = articles.find(
        (item) => item.type === type && item.id === id,
      )
      return article
        ? {
            ...article,
            contentFormat: 'markdown',
            content: null,
            text: article.text,
          }
        : null
    },
  }
  const doc: EvalDocument = {
    base,
    state: base,
    shared: spec.shared ?? false,
    meta: { title: '', slug: '', summary: '', tags: [], ...spec.meta },
    metaSchema: getWriteAgentMetaSchema('post'),
    selectionXml: spec.selection
      ? buildSelectionXml(base, { type: 'block', blockIds: spec.selection })
      : '',
    embeds,
    uploads,
    serverTools: createAgentServerTools(source),
    apply: (target) => {
      doc.state = target
    },
  }
  return doc
}

/** Blocks whose content differs between two states, by id; blocks without an id are new. */
export function changedBlocks(
  before: SerializedEditorState,
  after: SerializedEditorState,
) {
  const old = new Map(
    blocksOf(before).map((node) => [node.$?.blockId, blockXml(node)]),
  )
  const changed: string[] = []
  const added: BlockNode[] = []
  const kept = new Set<string>()
  for (const node of blocksOf(after)) {
    const id = node.$?.blockId
    if (!id || !old.has(id)) {
      added.push(node)
      continue
    }
    kept.add(id)
    if (old.get(id) !== blockXml(node)) changed.push(id)
  }
  const removed = [...old.keys()].filter(
    (id): id is string => Boolean(id) && !kept.has(id!),
  )
  return { changed, added, removed }
}
