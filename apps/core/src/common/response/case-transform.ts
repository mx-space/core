const ARRAY_SEGMENT = '[]'
export const BYPASS_CASE_TRANSFORM_ROOT = '$'
const IDENTIFIER_RE = /^[a-z][\dA-Za-z]*$/
const UPPER_RE = /[A-Z]/
const LOWER_UPPER_RE = /([\da-z])([A-Z])/g
const UPPER_LOWER_RE = /([A-Z]+)([A-Z][a-z])/g
const KEY_CACHE_LIMIT = 4096

const snakeKeyCache = new Map<string, string>()

// Boundary-aware for camelCase identifiers: `articleURL` → `article_url`,
// `userIDList` → `user_id_list`, while preserving non-identifier / PascalCase
// dictionary keys verbatim.
export const snakeKey = (key: string): string => {
  const cached = snakeKeyCache.get(key)
  if (cached !== undefined) return cached
  const converted =
    !IDENTIFIER_RE.test(key) || !UPPER_RE.test(key)
      ? key
      : key
          .replaceAll(UPPER_LOWER_RE, '$1_$2')
          .replaceAll(LOWER_UPPER_RE, '$1_$2')
          .toLowerCase()
  if (snakeKeyCache.size >= KEY_CACHE_LIMIT) snakeKeyCache.clear()
  snakeKeyCache.set(key, converted)
  return converted
}

const parseBypassPath = (path: string): string[] => {
  if (path === BYPASS_CASE_TRANSFORM_ROOT) return []

  return path
    .split('.')
    .flatMap((segment) =>
      segment.endsWith(ARRAY_SEGMENT)
        ? [segment.slice(0, -ARRAY_SEGMENT.length), ARRAY_SEGMENT]
        : [segment],
    )
    .filter(Boolean)
}

const isExactBypass = (segments: string[], bypass: string[][]): boolean =>
  bypass.some(
    (path) =>
      path.length === segments.length &&
      path.every((part, index) => part === segments[index]),
  )

const isPassthroughValue = (value: unknown): boolean =>
  value === null ||
  typeof value !== 'object' ||
  value instanceof Date ||
  ArrayBuffer.isView(value)

const transformNoBypass = (value: unknown): unknown => {
  if (isPassthroughValue(value)) {
    return value
  }
  if (Array.isArray(value)) {
    const out = Array.from({ length: value.length })
    for (let i = 0; i < value.length; i++) {
      out[i] = transformNoBypass(value[i])
    }
    return out
  }
  const src = value as Record<string, unknown>
  const result: Record<string, unknown> = {}
  for (const key in src) {
    if (Object.prototype.hasOwnProperty.call(src, key)) {
      result[snakeKey(key)] = transformNoBypass(src[key])
    }
  }
  return result
}

const transform = (
  value: unknown,
  segments: string[],
  bypass: string[][],
): unknown => {
  if (isPassthroughValue(value)) {
    return value
  }
  if (Array.isArray(value)) {
    const childSegments = [...segments, ARRAY_SEGMENT]
    if (isExactBypass(childSegments, bypass)) {
      return value
    }
    return value.map((item) => transform(item, childSegments, bypass))
  }
  const result: Record<string, unknown> = {}
  for (const [key, item] of Object.entries(value as Record<string, unknown>)) {
    const childSegments = [...segments, key]
    result[snakeKey(key)] = isExactBypass(childSegments, bypass)
      ? item
      : transform(item, childSegments, bypass)
  }
  return result
}

export const transformResponseCase = (
  value: unknown,
  bypassPaths: string[] = [],
): unknown => {
  if (bypassPaths.length === 0) {
    return transformNoBypass(value)
  }
  const bypass = bypassPaths.map(parseBypassPath)
  return isExactBypass([], bypass) ? value : transform(value, [], bypass)
}
