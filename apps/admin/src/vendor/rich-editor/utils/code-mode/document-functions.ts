import {
  deserializeMxLitexmlToLexical,
  serializeMxLexicalNodesToLitexml,
} from '@mx-space/editor'
import type { SerializedLexicalNode } from 'lexical'

import { extractText } from '../document-code/workspace-helpers'
import type { DocumentSession } from './document-workspace'
import type { CodeFunction } from './functions'

type Block = SerializedLexicalNode & {
  $?: { blockId?: string }
  type?: string
  tag?: string
  listType?: string
}

const DOC = 'doc'
const SNIPPET = 60

const idOf = (block: Block) => block.$?.blockId
const typeOf = (block: Block) =>
  (block.type === 'heading'
    ? block.tag
    : block.type === 'list'
      ? `${block.listType}-list`
      : block.type) ?? 'unknown'

export const blockXml = (blocks: Block[]) =>
  serializeMxLexicalNodesToLitexml(blocks as never, { compact: false })

function mintBlockId(used: Set<string>) {
  let id = crypto.randomUUID().replaceAll('-', '').slice(0, 21)
  while (used.has(id)) id = crypto.randomUUID().replaceAll('-', '').slice(0, 21)
  used.add(id)
  return id
}

function parseBlocks(xml: unknown): Block[] {
  if (typeof xml !== 'string' || !xml.trim())
    throw new Error('xml must be a non-empty LiteXML string.')
  if (/^\s*<doc[\s>]/.test(xml))
    throw new Error('Pass the blocks themselves, without the <doc> wrapper.')
  try {
    return deserializeMxLitexmlToLexical(`<doc>${xml}</doc>`).root
      .children as Block[]
  } catch (error) {
    throw new Error(
      `Could not parse the XML: ${error instanceof Error ? error.message : String(error)}`,
      { cause: error },
    )
  }
}

const text = (value: unknown, name: string) => {
  if (typeof value !== 'string') throw new Error(`${name} must be a string.`)
  return value
}

export interface DocumentFunctionsOptions {
  session: () => Promise<DocumentSession>
  touch: (path: string) => void
  selection: () => string
  review: () => string
}

/** doc.*: the article as blocks of LiteXML. Changes go to the run's working copy; repl projects them when the script ends. */
export function createDocumentFunctions(
  options: DocumentFunctionsOptions,
): CodeFunction[] {
  const blocks = async () => {
    const session = await options.session()
    options.touch('/doc.xml')
    return { session, list: session.working.root.children as Block[] }
  }
  const indexOf = (list: Block[], id: unknown) => {
    const index = list.findIndex((block) => idOf(block) === id)
    if (index === -1)
      throw new Error(
        `No block with id ${String(id)}. Read doc.outline() for ids.`,
      )
    return index
  }
  // New blocks get ids now, so the script can read or return them; an id that already exists elsewhere is refused.
  const adopt = (
    list: Block[],
    incoming: Block[],
    keep?: { index: number; id: string },
  ) => {
    const used = new Set(
      list.map(idOf).filter((id): id is string => Boolean(id)),
    )
    if (keep) used.delete(keep.id)
    // The replaced block keeps its id: on the block that names it, or else on the first block without one.
    const named = keep
      ? incoming.findIndex((block) => idOf(block) === keep.id)
      : -1
    const kept =
      named !== -1 ? named : keep && incoming[0] && !idOf(incoming[0]) ? 0 : -1
    return incoming.map((block, position) => {
      if (keep && position === kept) {
        used.add(keep.id)
        return { ...block, $: { ...block.$, blockId: keep.id } }
      }
      const id = idOf(block)
      if (id && used.has(id))
        throw new Error(
          `Block id ${id} already exists. Leave id out on new blocks.`,
        )
      const blockId = id ?? mintBlockId(used)
      used.add(blockId)
      return { ...block, $: { ...block.$, blockId } }
    })
  }
  const commit = (session: DocumentSession, list: Block[]) => {
    session.working = {
      ...session.working,
      root: { ...session.working.root, children: list as never },
    }
    session.changed = true
  }

  return [
    {
      name: `${DOC}.outline`,
      signature: 'outline(): Promise<string>',
      note: 'id type text, one line per block',
      run: async () => {
        const { list } = await blocks()
        return list
          .map((block) =>
            `${idOf(block) ?? '-'} ${typeOf(block)} ${extractText(block).replaceAll(/\s+/g, ' ').trim().slice(0, 80)}`.trim(),
          )
          .join('\n')
      },
    },
    {
      name: `${DOC}.read`,
      signature: 'read(ids?: string[]): Promise<string>',
      note: 'LiteXML; every block without ids',
      run: async ([ids]) => {
        const { list } = await blocks()
        if (ids === undefined || ids === null) return blockXml(list)
        if (!Array.isArray(ids))
          throw new Error('ids must be an array of block ids.')
        return blockXml(ids.map((id) => list[indexOf(list, id)]))
      },
    },
    {
      name: `${DOC}.find`,
      signature:
        'find(text: string, regex?: boolean): Promise<{ id: string; text: string }[]>',
      // A pattern is the model's own code: it is matched inside the sandbox, under its time limit, never on the page.
      sandbox: `async (call, query, regex) => {
  const blocks = await call();
  const source = String(query);
  const pattern = regex ? new RegExp(source, 'i') : null;
  const needle = source.toLowerCase();
  return blocks.flatMap(({ id, text }) => {
    let at, length;
    if (pattern) {
      const match = pattern.exec(text);
      if (!match) return [];
      at = match.index;
      length = match[0].length;
    } else {
      at = text.toLowerCase().indexOf(needle);
      if (at === -1) return [];
      length = needle.length;
    }
    return [{ id, text: text.slice(Math.max(0, at - ${SNIPPET}), at + length + ${SNIPPET}) }];
  });
}`,
      run: async () => {
        const { list } = await blocks()
        return list.map((block) => ({
          id: idOf(block) ?? '',
          text: extractText(block),
        }))
      },
    },
    {
      name: `${DOC}.edit`,
      signature: 'edit(id: string, old: string, replacement: string)',
      note: "replace one exact piece of the block's LiteXML, as read() shows it",
      run: async ([id, old, replacement]) => {
        const { session, list } = await blocks()
        const index = indexOf(list, id)
        const source = blockXml([list[index]])
        const find = text(old, 'old')
        if (!find) throw new Error('old must not be empty.')
        const count = source.split(find).length - 1
        if (count === 0)
          throw new Error(`old was not found in block ${String(id)}: ${source}`)
        if (count > 1)
          throw new Error(
            `old appears ${count} times in block ${String(id)}; include more context.`,
          )
        const next = parseBlocks(
          source.replace(find, () => text(replacement, 'replacement')),
        )
        commit(
          session,
          list.toSpliced(
            index,
            1,
            ...adopt(list, next, { index, id: String(id) }),
          ),
        )
      },
    },
    {
      name: `${DOC}.replace`,
      signature: 'replace(id: string, xml: string): Promise<string[]>',
      note: 'the first block keeps id',
      run: async ([id, xml]) => {
        const { session, list } = await blocks()
        const index = indexOf(list, id)
        const next = adopt(list, parseBlocks(xml), { index, id: String(id) })
        commit(session, list.toSpliced(index, 1, ...next))
        return next.map(idOf)
      },
    },
    {
      name: `${DOC}.insert`,
      signature:
        "insert(at: { after: string } | { before: string } | 'start' | 'end', xml: string): Promise<string[]>",
      note: 'new ids',
      run: async ([at, xml]) => {
        const { session, list } = await blocks()
        let index: number
        if (at === 'start') index = 0
        else if (at === 'end') index = list.length
        else if (at && typeof at === 'object' && 'after' in at)
          index = indexOf(list, (at as { after: unknown }).after) + 1
        else if (at && typeof at === 'object' && 'before' in at)
          index = indexOf(list, (at as { before: unknown }).before)
        else
          throw new Error(
            "at must be { after: id }, { before: id }, 'start' or 'end'.",
          )
        const next = adopt(list, parseBlocks(xml))
        commit(session, list.toSpliced(index, 0, ...next))
        return next.map(idOf)
      },
    },
    {
      name: `${DOC}.remove`,
      signature: 'remove(id: string)',
      run: async ([id]) => {
        const { session, list } = await blocks()
        commit(session, list.toSpliced(indexOf(list, id), 1))
      },
    },
    {
      name: `${DOC}.selection`,
      signature: 'selection(): Promise<string>',
      run: () => options.selection(),
    },
    {
      name: `${DOC}.review`,
      signature: 'review(): Promise<string>',
      run: () => options.review(),
    },
  ]
}
