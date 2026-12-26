import { AGENT_ATTACHMENTS_DIR, type AgentFileSnapshot } from '@mx-space/ai'
import {
  deserializeMxLitexmlToLexical,
  serializeMxLexicalNodesToLitexml,
} from '@mx-space/editor'
import { createTwoFilesPatch } from 'diff'

export type KnownFiles = Record<string, string>

export interface FileReconcileResult {
  reminder: string | null
  known: KnownFiles
  paths: string[]
}

const EMBEDS_DIR = '/embeds/'
const DOC_PATH = '/doc.xml'
export const USER_ATTACHMENT_NOTE =
  '(attached by the user, not a workspace file; full content below):'
const REMINDER_OPEN = '<system-reminder>\n'
const REMINDER_CLOSE = '\n</system-reminder>\n\n'

export function stripSystemReminder(text: string): string {
  if (!text.startsWith(REMINDER_OPEN)) return text
  const end = text.indexOf(REMINDER_CLOSE)
  return end === -1 ? text : text.slice(end + REMINDER_CLOSE.length)
}

export function recordFiles(
  known: KnownFiles,
  snapshots: readonly AgentFileSnapshot[],
): KnownFiles {
  const next = { ...known }
  for (const { path, content } of snapshots) next[path] = content
  return next
}

export function reconcileFiles(
  known: KnownFiles,
  snapshots: readonly AgentFileSnapshot[],
): FileReconcileResult {
  const next = { ...known }
  const sections: string[] = []
  const paths: string[] = []

  for (const { path, content, attach } of snapshots) {
    const previous = known[path]
    if (previous === undefined) {
      if (!attach || content.trim() === '') continue
      const note = path.startsWith(AGENT_ATTACHMENTS_DIR)
        ? USER_ATTACHMENT_NOTE
        : '(attached by the user):'
      sections.push(`${path} ${note}\n${content}`)
    } else if (previous === content) {
      continue
    } else if (path.startsWith(EMBEDS_DIR)) {
      sections.push(
        `${path} has a new version since you last saw it, not through your own tool calls. Read it again with embeds.read if you need its content.`,
      )
    } else {
      sections.push(
        (path === DOC_PATH && describeBlockChanges(previous, content)) ||
          describeChange(path, previous, content),
      )
    }
    next[path] = content
    paths.push(path)
  }

  return {
    reminder: sections.length
      ? `<system-reminder>\n${sections.join('\n\n')}\n</system-reminder>`
      : null,
    known: next,
    paths,
  }
}

function describeChange(path: string, previous: string, current: string) {
  const patch = createTwoFilesPatch(
    path,
    path,
    ensureTrailingNewline(previous),
    ensureTrailingNewline(current),
    'last seen by you',
    'current',
  )
  const body = patch.split('\n').slice(2).join('\n').trimEnd()
  return [
    `${path} changed since you last saw it, not through your own tool calls: the user edited the article or reviewed your proposals.`,
    'Unified diff from your last view to the current content:',
    '```diff',
    body,
    '```',
  ].join('\n')
}

type Block = { $?: { blockId?: string } }

function blocksOf(xml: string): Array<[string | undefined, string]> {
  const state = deserializeMxLitexmlToLexical(xml)
  return (state.root.children as Block[]).map((block) => [
    block.$?.blockId,
    serializeMxLexicalNodesToLitexml([block] as never, {
      compact: false,
    }).trimEnd(),
  ])
}

/** The article's blocks that someone else changed, added or removed, instead of a diff of the whole file. */
function describeBlockChanges(previous: string, current: string) {
  let before: Array<[string | undefined, string]>
  let after: Array<[string | undefined, string]>
  try {
    before = blocksOf(previous)
    after = blocksOf(current)
  } catch {
    return null
  }
  const old = new Map(before.filter(([id]) => id) as Array<[string, string]>)
  const seen = new Set<string>()
  const lines: string[] = []
  let previousId: string | undefined
  for (const [id, xml] of after) {
    if (id && old.has(id)) {
      seen.add(id)
      if (old.get(id) !== xml)
        lines.push(`- changed ${id}, was:\n${old.get(id)}\nnow:\n${xml}`)
    } else {
      lines.push(
        `- added ${previousId ? `after ${previousId}` : 'at the start'}:\n${xml}`,
      )
    }
    previousId = id ?? previousId
  }
  for (const [id] of old) if (!seen.has(id)) lines.push(`- removed ${id}`)
  if (!lines.length) return null
  return [
    'The article changed since you last saw it, not through your own edits: the user edited it or reviewed your proposals. The blocks that changed:',
    ...lines,
  ].join('\n')
}

function ensureTrailingNewline(text: string) {
  return text.endsWith('\n') ? text : `${text}\n`
}
