import type { AgentOperation } from '@haklex/rich-agent-core'
import type { AgentFileSnapshot } from '@mx-space/ai'
import {
  deserializeMxLitexmlToLexical,
  serializeMxLexicalToLitexml,
} from '@mx-space/editor'
import type { SerializedEditorState } from 'lexical'

import { diffDocumentStates } from '../document-code/diff-document-states'
import type { EmbedMount, EmbedView } from '../document-code/embed-mount'
import { EMBEDS_DIR } from '../document-code/embed-mount'
import {
  focusOf,
  keepUntouchedBlocks,
} from '../document-code/workspace-helpers'
import { createDocumentFunctions } from './document-functions'
import type { CodeFunction, ScriptProjection } from './functions'
import { WorkspaceFiles } from './workspace-files'

export const DOC_PATH = '/doc.xml'
export const SELECTION_PATH = '/selection.xml'
export const REVIEW_PATH = '/review.xml'
const TRACKED_PATHS = [DOC_PATH, SELECTION_PATH, REVIEW_PATH]
const ATTACHED_PATHS = new Set([SELECTION_PATH, REVIEW_PATH])
// doc.* assigns every id itself, so a block without its old id was removed on purpose.
const TRUST_IDS = { trustIds: true }

export interface CreateDocumentWorkspaceOptions {
  applyDocument?: (target: SerializedEditorState, focusBlockId?: string) => void
  ownsWrites?: () => boolean
  onSeed?: () => void
  getEditorState: () => SerializedEditorState | null
  getBaseState?: () => SerializedEditorState | null
  getSelectionXml?: () => string
  getReviewXml?: () => string
  embeds?: EmbedMount
}

export interface DocumentSession {
  base: SerializedEditorState
  /** The document as the editor holds it for this run. */
  view: SerializedEditorState
  /** The agent's working copy, embeds shown as /embeds paths. */
  working: SerializedEditorState
  files: WorkspaceFiles
  ownsWrites: boolean
  emittedOperations: boolean
  lastEmittedXml: string
  /** The working copy changed since the last projection. */
  changed: boolean
}

export type DocumentWorkspace = ReturnType<typeof createDocumentWorkspace>

const xmlOf = (state: SerializedEditorState) =>
  serializeMxLexicalToLitexml(state, { compact: false })

function summarize(operations: AgentOperation[]) {
  const parts = operations.map((operation) => {
    if (operation.op === 'replace') return `replaced ${operation.blockId}`
    if (operation.op === 'delete') return `removed ${operation.blockId}`
    return `inserted ${focusOf(operation) ?? 'a block'}`
  })
  return parts.length ? `Document: ${parts.join(', ')}.` : undefined
}

export function createDocumentWorkspace(
  options: CreateDocumentWorkspaceOptions,
) {
  let session: DocumentSession | null = null
  let lastTouched = new Set<string>()

  const viewOf = (
    editorState: SerializedEditorState,
    remember: boolean,
  ): EmbedView =>
    options.embeds?.toView(editorState, { remember }) ?? {
      state: editorState,
      files: {},
      readonly: [],
      versions: {},
    }

  const seedFiles = (view: EmbedView) => ({
    [DOC_PATH]: xmlOf(view.state),
    [SELECTION_PATH]: options.getSelectionXml?.() ?? '',
    [REVIEW_PATH]: options.getReviewXml?.() ?? '',
  })

  const beginRun = () => {
    session = null
    lastTouched = new Set()
  }

  const ensureSession = async (): Promise<DocumentSession> => {
    if (session) return session
    const editorState = options.getEditorState()
    const base = options.getBaseState?.() ?? editorState
    if (!editorState || !base) throw new Error('The editor is not ready.')
    await options.embeds?.prefetch(editorState)
    const view = viewOf(editorState, true)
    options.onSeed?.()
    const locked = options.embeds?.canUpload()
      ? view.readonly
      : Object.keys(view.files)
    session = {
      base,
      view: editorState,
      working: view.state,
      files: new WorkspaceFiles(view.files, [], locked),
      ownsWrites: options.ownsWrites?.() ?? Boolean(options.applyDocument),
      emittedOperations: false,
      lastEmittedXml: xmlOf(view.state),
      changed: false,
    }
    return session
  }

  const snapshotFiles = (): AgentFileSnapshot[] => {
    // While the run owns its writes, other people's edits stay out of the agent's view until
    // its next turn, so the files it is told about must be its own copy.
    const owned = session?.ownsWrites ? session : null
    const editorState = owned ? owned.view : options.getEditorState()
    if (!editorState) return []
    const view = viewOf(editorState, false)
    const files = owned
      ? { ...seedFiles(view), [DOC_PATH]: owned.lastEmittedXml }
      : seedFiles(view)
    return [
      ...TRACKED_PATHS.map((path) =>
        ATTACHED_PATHS.has(path)
          ? { attach: true, content: files[path], path }
          : { content: files[path], path },
      ),
      ...Object.entries(view.versions).map(([path, content]) => ({
        content,
        path,
      })),
    ]
  }

  // Report the files as the editor now holds them: a write that failed to apply never
  // reached the document, and the next turn's snapshot must match what is recorded here.
  const touchedFiles = () =>
    snapshotFiles().filter((file) => lastTouched.has(file.path))

  const resolveEmbeds = async (
    current: DocumentSession,
    parsed: SerializedEditorState,
  ) => {
    if (!options.embeds)
      return {
        state: parsed,
        rewrite: null as SerializedEditorState | null,
        notices: [] as string[],
      }
    const minted = diffDocumentStates(current.base, parsed, TRUST_IDS)
    if (!minted.ok) throw new Error(minted.message)
    const state = await options.embeds.fromView(
      minted.nextState,
      async (path) => current.files.peek(path),
    )
    const report = options.embeds.takeReport()
    for (const [path, text] of Object.entries(report.files)) {
      current.files.put(path, text)
      lastTouched.add(path)
    }
    return {
      state,
      rewrite:
        report.view ?? (minted.mintedIds.length > 0 ? minted.nextState : null),
      notices: report.notices,
    }
  }

  const project = async (
    current: DocumentSession,
    embedsWritten: boolean,
  ): Promise<ScriptProjection> => {
    const xml = xmlOf(current.working)
    if (xml === current.lastEmittedXml && !embedsWritten) return {}
    let parsed = deserializeMxLitexmlToLexical(xml)
    const resolved = await resolveEmbeds(current, parsed)
    const notice = resolved.notices.join('\n') || undefined
    parsed = resolved.state
    const diff = diffDocumentStates(current.base, parsed, TRUST_IDS)
    if (!diff.ok) throw new Error(diff.message)
    const viewDiff = diffDocumentStates(current.view, parsed, TRUST_IDS)
    const unchangedFromView = viewDiff.ok && viewDiff.operations.length === 0

    const rewriteFrom =
      resolved.rewrite ?? (diff.mintedIds.length > 0 ? diff.nextState : null)
    current.lastEmittedXml = rewriteFrom ? xmlOf(rewriteFrom) : xml
    current.working = deserializeMxLitexmlToLexical(current.lastEmittedXml)
    lastTouched.add(DOC_PATH)

    if (current.ownsWrites && options.applyDocument) {
      const applied = diffDocumentStates(
        current.view,
        diff.nextState,
        TRUST_IDS,
      )
      if (!applied.ok) throw new Error(applied.message)
      if (applied.operations.length === 0) return { note: notice }
      // LiteXML drops inline style, alignment and indent, so only blocks the agent changed may
      // come from the parsed document; every other block keeps the editor's own JSON.
      const target = keepUntouchedBlocks(
        current.view,
        diff.nextState,
        applied.operations,
      )
      options.applyDocument(target, focusOf(applied.operations.at(-1)))
      current.base = target
      current.view = target
      lastTouched.add(REVIEW_PATH)
      return {
        note:
          [summarize(applied.operations), notice].filter(Boolean).join('\n') ||
          undefined,
      }
    }

    if (unchangedFromView && !current.emittedOperations) return { note: notice }
    current.emittedOperations = true
    lastTouched.add(REVIEW_PATH)
    return {
      operations: diff.operations,
      operationsMode: 'replace',
      note:
        [summarize(viewDiff.ok ? viewDiff.operations : diff.operations), notice]
          .filter(Boolean)
          .join('\n') || undefined,
    }
  }

  /** Projects the script's edits once it settles; repl attaches what this returns to the script's result. */
  const finish = async (): Promise<ScriptProjection> => {
    const current = session
    if (!current) return {}
    const isEmbed = (path: string) => path.startsWith(`${EMBEDS_DIR}/`)
    const { touched, written } = current.files
    for (const path of touched) if (isEmbed(path)) lastTouched.add(path)
    const embedsWritten = [...written].some(isEmbed)
    current.files.reset()
    if (!current.changed && !embedsWritten) return {}
    current.changed = false
    const applied = current.lastEmittedXml
    try {
      return await project(current, embedsWritten)
    } catch (error) {
      // Back to what the document last took, so the model's retry does not land on top of the refused edits.
      current.lastEmittedXml = applied
      current.working = deserializeMxLitexmlToLexical(applied)
      const message = error instanceof Error ? error.message : String(error)
      return {
        note: `The document edits were not applied: ${message}\nThe working copy is back to the document as it was; doc.outline() shows it.`,
      }
    }
  }

  const touch = (path: string) => lastTouched.add(path)

  const functions: CodeFunction[] = createDocumentFunctions({
    session: ensureSession,
    touch,
    selection: () => {
      touch(SELECTION_PATH)
      return options.getSelectionXml?.() ?? ''
    },
    review: () => {
      touch(REVIEW_PATH)
      return options.getReviewXml?.() ?? ''
    },
  })

  const addEmbedFile = async (url: string, name: string) => {
    const current = await ensureSession()
    if (!options.embeds) throw new Error('The editor is not ready.')
    const { path, content } = options.embeds.registerMedia(url, name)
    current.files.put(path, content)
    current.files.lock(path)
    return path
  }

  return {
    addEmbedFile,
    beginRun,
    ensureSession,
    finish,
    functions,
    snapshotFiles,
    touchedFiles,
  }
}
