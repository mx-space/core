import type { SnippetObject } from '~/api/snippets'
import { API_URL } from '~/constants/env'
import { SnippetModel, SnippetType } from '~/models/snippet'

const EXPANDED_STORAGE_KEY = 'snippets:expanded-prefixes'

export function hydrateExpandedPrefixes(): Record<string, boolean> {
  if (typeof window === 'undefined') return {}
  try {
    const raw = window.localStorage.getItem(EXPANDED_STORAGE_KEY)
    if (!raw) return {}
    const parsed = JSON.parse(raw)
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed))
      return {}
    const out: Record<string, boolean> = {}
    for (const [k, v] of Object.entries(parsed)) {
      if (typeof v === 'boolean') out[k] = v
    }
    return out
  } catch {
    return {}
  }
}

export function persistExpandedPrefixes(value: Record<string, boolean>) {
  if (typeof window === 'undefined') return
  try {
    window.localStorage.setItem(EXPANDED_STORAGE_KEY, JSON.stringify(value))
  } catch {
    // storage may be full or disabled; persistence is best-effort
  }
}

export function collectAncestorPrefixes(path: string): string[] {
  const out: string[] = []
  let cursor = path
  while (true) {
    const idx = cursor.lastIndexOf('/')
    if (idx === -1) break
    cursor = cursor.slice(0, idx)
    if (!cursor) break
    out.push(`${cursor}/`)
  }
  return out
}

export function toSnippetModel(object: SnippetObject): SnippetModel {
  return {
    ...new SnippetModel(),
    ...object,
    raw: '',
    type: object.type ?? SnippetType.Text,
  }
}

export function buildSnippetExternalUrl(snippet: SnippetModel) {
  return `${API_URL}/s/${snippet.path}`
}

export function normalizeFolderPrefix(prefix: string) {
  const normalized = prefix.trim().replaceAll(/^\/+|\/+$/g, '')
  return normalized ? `${normalized}/` : ''
}

export function getParentPrefix(path: string) {
  const index = path.lastIndexOf('/')
  return index === -1 ? '' : path.slice(0, index + 1)
}

export function nextUntitledFileBasename(
  prefix: string,
  snippets: SnippetModel[],
) {
  const normalizedPrefix = normalizeFolderPrefix(prefix)
  const existing = new Set(snippets.map((snippet) => snippet.path))
  const base = `${normalizedPrefix}new.json`
  if (!existing.has(base)) return 'new.json'
  for (let i = 2; i < 1000; i++) {
    const candidate = `${normalizedPrefix}new-${i}.json`
    if (!existing.has(candidate)) return `new-${i}.json`
  }
  return `new-${Date.now()}.json`
}

export function nextUntitledFilePath(prefix: string, snippets: SnippetModel[]) {
  return `${normalizeFolderPrefix(prefix)}${nextUntitledFileBasename(prefix, snippets)}`
}
