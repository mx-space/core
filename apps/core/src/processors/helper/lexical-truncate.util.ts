import { mxLexicalToMarkdown } from '@mx-space/editor'

interface LexicalEditorState {
  root: {
    children: unknown[]
    [key: string]: unknown
  }
  [key: string]: unknown
}

function parseLexicalState(contentJson: string): LexicalEditorState {
  const parsed = JSON.parse(contentJson)
  if (!parsed?.root || !Array.isArray(parsed.root.children)) {
    throw new Error('Invalid Lexical editor state: missing root.children')
  }
  return parsed
}

export function truncateLexicalContent(
  contentJson: string,
  nBlocks: number,
): string {
  const state = parseLexicalState(contentJson)

  if (nBlocks >= state.root.children.length) {
    return contentJson
  }

  const truncated: LexicalEditorState = {
    ...state,
    root: {
      ...state.root,
      children: state.root.children.slice(0, Math.max(nBlocks, 0)),
    },
  }

  return JSON.stringify(truncated)
}

export function renderTeaserText(truncatedJson: string): string {
  parseLexicalState(truncatedJson)
  return mxLexicalToMarkdown(truncatedJson)
}

export function countTopLevelBlocks(contentJson: string): number {
  return parseLexicalState(contentJson).root.children.length
}

function resolveEffectiveBlocksFromCount(
  blockCount: number,
  configuredPreviewBlocks: unknown,
): number {
  const configured =
    typeof configuredPreviewBlocks === 'number' &&
    Number.isFinite(configuredPreviewBlocks)
      ? Math.max(1, Math.floor(configuredPreviewBlocks))
      : 3
  return Math.max(0, Math.min(configured, blockCount - 1))
}

export function resolveEffectivePreviewBlocks(
  contentJson: string,
  configuredPreviewBlocks: unknown,
): number {
  return resolveEffectiveBlocksFromCount(
    countTopLevelBlocks(contentJson),
    configuredPreviewBlocks,
  )
}

interface PublicPostSource {
  isPremium?: boolean | null
  text?: string | null
  content?: string | null
  meta?: { paywall?: { previewBlocks?: unknown } } | null
}

function truncateParsedState(
  post: PublicPostSource,
): { state: LexicalEditorState; raw: string; unchanged: boolean } | null {
  if (typeof post.content !== 'string' || !post.content) return null
  try {
    const parsed = parseLexicalState(post.content)
    const effectiveN = resolveEffectiveBlocksFromCount(
      parsed.root.children.length,
      post.meta?.paywall?.previewBlocks,
    )
    if (effectiveN >= parsed.root.children.length) {
      return { state: parsed, raw: post.content, unchanged: true }
    }
    const truncated: LexicalEditorState = {
      ...parsed,
      root: {
        ...parsed.root,
        children: parsed.root.children.slice(0, Math.max(effectiveN, 0)),
      },
    }
    return { state: truncated, raw: '', unchanged: false }
  } catch {
    return null
  }
}

export function getPublicPreview(post: PublicPostSource): {
  text: string
  content: string | null
} {
  if (!post.isPremium) {
    return {
      text: post.text ?? '',
      content: typeof post.content === 'string' ? post.content : null,
    }
  }
  const result = truncateParsedState(post)
  if (!result) return { text: '', content: null }
  const content = result.unchanged ? result.raw : JSON.stringify(result.state)
  try {
    const text = mxLexicalToMarkdown(result.state as any)
    return { text, content }
  } catch {
    return { text: '', content }
  }
}

export function getPublicText(post: PublicPostSource): string {
  if (!post.isPremium) return post.text ?? ''

  const result = truncateParsedState(post)
  if (!result) return ''
  try {
    return mxLexicalToMarkdown(result.state as any)
  } catch {
    return ''
  }
}

export function getPublicContent(post: PublicPostSource): string | null {
  if (!post.isPremium) {
    return typeof post.content === 'string' ? post.content : null
  }
  const result = truncateParsedState(post)
  if (!result) return null
  return result.unchanged ? result.raw : JSON.stringify(result.state)
}
