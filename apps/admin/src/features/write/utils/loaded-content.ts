import type { LexicalEditor, SerializedEditorState } from 'lexical'

const stripBlockIds = (value: unknown): unknown => {
  if (Array.isArray(value)) return value.map(stripBlockIds)
  if (!value || typeof value !== 'object') return value
  const result: Record<string, unknown> = {}
  for (const [key, item] of Object.entries(value)) {
    if (key === '$' && item && typeof item === 'object') {
      const { blockId: _blockId, ...state } = item as Record<string, unknown>
      if (Object.keys(state).length > 0) result[key] = stripBlockIds(state)
      continue
    }
    result[key] = stripBlockIds(item)
  }
  return result
}

const isEmptyDocument = (value: SerializedEditorState) =>
  value.root.children.every(
    (child) =>
      child.type === 'paragraph' &&
      (child as { children?: unknown[] }).children?.length === 0,
  )

export const loadedContentKey = (value: SerializedEditorState) =>
  isEmptyDocument(value) ? '' : JSON.stringify(stripBlockIds(value))

// The editor re-serializes what it loaded on mount (block ids minted, default
// fields filled, keys reordered). Matching those emissions against the state
// captured at editor-ready, before any input, tells load normalization apart
// from a real edit.
export function createLoadedContentTracker() {
  let loadedKey: string | null = null
  return {
    capture(editor: LexicalEditor | null) {
      loadedKey = editor
        ? loadedContentKey(editor.getEditorState().toJSON())
        : null
    },
    matches(value: SerializedEditorState) {
      if (loadedKey === null) return false
      if (loadedKey === loadedContentKey(value)) return true
      loadedKey = null
      return false
    },
  }
}
