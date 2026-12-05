import { isPlainObject } from '.'

export interface CamelcaseKeysOptions {
  /**
   * Predicate to keep a key untouched. Composed (OR) with the built-in
   * legacy MongoDB ObjectId skip — pass this for application-level
   * identity-keyed maps (URL keys, snowflakes, slugs, …) that the generic
   * function has no business knowing about on its own.
   */
  shouldSkipKey?: (key: string) => boolean
}

/**
 * A simple camelCase function that only handles strings, but not handling symbol, date, or other complex case.
 * If you need to handle more complex cases, please use camelcase-keys package.
 *
 * Built-in: skip Mongo ObjectId-shaped keys (24 hex chars) — kept for
 * historical MongoDB-era responses where ObjectIds appear as map keys.
 *
 * Anything else that should not be camelcased (URL keys, custom IDs) must be
 * declared by the caller via {@link CamelcaseKeysOptions.shouldSkipKey}.
 */
export const camelcaseKeys = <T = any>(
  obj: any,
  options: CamelcaseKeysOptions = {},
): T => {
  if (Array.isArray(obj)) {
    return obj.map((x) => camelcaseKeys(x, options)) as any
  }

  if (isPlainObject(obj)) {
    return Object.keys(obj).reduce((result: any, key) => {
      const skip = isMongoId(key) || options.shouldSkipKey?.(key) === true
      const nextKey = skip ? key : camelcase(key)
      result[nextKey] = camelcaseKeys(obj[key], options)
      return result
    }, {}) as any
  }

  return obj
}

const SNAKE_IDENTIFIER_RE = /^[a-zA-Z][\da-zA-Z_]*$/

export function camelcase(str: string) {
  // Legacy MongoDB primary key mapping (`_id` → `id`) kept for backwards compatibility.
  if (str === '_id') return 'id'
  // Only convert snake_case identifiers emitted by the server wire format.
  // Leading underscores (`__meta`), BCP-47 tags (`zh-CN`), URLs, UUIDs, and
  // other non-identifier dictionary keys stay verbatim.
  if (!SNAKE_IDENTIFIER_RE.test(str)) return str
  return str.replaceAll(/_([a-zA-Z])/g, (_, ch: string) => ch.toUpperCase())
}
const isMongoId = (id: string) => id.length === 24 && /^[\da-f]{24}$/i.test(id)
