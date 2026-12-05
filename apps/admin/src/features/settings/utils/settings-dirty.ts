import { cloneJson, isDeepEqual } from './settings'

type ConfigMap = Record<string, unknown>

export function groupDirtyKeys(
  origin: ConfigMap,
  configs: ConfigMap,
  groupKeys: readonly string[],
) {
  return groupKeys.filter((key) => !isDeepEqual(origin[key], configs[key]))
}

export function restoreKeys(
  configs: ConfigMap,
  origin: ConfigMap,
  keys: readonly string[],
): ConfigMap {
  const next = { ...configs }
  for (const key of keys) {
    if (key in origin) next[key] = cloneJson(origin[key])
    else delete next[key]
  }
  return next
}
