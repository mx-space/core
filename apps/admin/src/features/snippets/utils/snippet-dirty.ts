import type { CreateSnippetData } from '~/api/snippets'

export function isSnippetFormDirty(
  baseline: CreateSnippetData,
  form: CreateSnippetData,
) {
  const keys = new Set([...Object.keys(baseline), ...Object.keys(form)])
  for (const key of keys) {
    const k = key as keyof CreateSnippetData
    if (!Object.is(baseline[k], form[k])) return true
  }
  return false
}
