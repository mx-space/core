import type { SnippetModel } from '~/models/snippet'
import { SnippetType } from '~/models/snippet'

import type { SnippetTreeNode } from '../components/SnippetList'

export interface SnippetOverviewBucket {
  count: number
  key: string
}

export interface SnippetOverview {
  byFolder: SnippetOverviewBucket[]
  byType: SnippetOverviewBucket[]
  disabled: number
  folders: number
  functions: number
  privateCount: number
  recent: SnippetModel[]
  total: number
}

export const SNIPPET_ROOT_BUCKET = ''

const BUCKET_LIMIT = 6
const RECENT_LIMIT = 6

function countFolders(nodes: SnippetTreeNode[]): number {
  let n = 0
  for (const node of nodes) {
    if (node.kind !== 'folder') continue
    n += 1 + countFolders(node.children)
  }
  return n
}

function sortBuckets(map: Map<string, number>) {
  return [...map.entries()]
    .map(([key, count]) => ({ count, key }))
    .sort((a, b) => b.count - a.count || a.key.localeCompare(b.key))
}

function timestampOf(snippet: SnippetModel) {
  const value = snippet.updatedAt ? Date.parse(snippet.updatedAt) : Number.NaN
  return Number.isNaN(value) ? 0 : value
}

export function buildSnippetOverview(
  snippets: SnippetModel[],
  treeNodes: SnippetTreeNode[],
): SnippetOverview {
  const types = new Map<string, number>()
  const folders = new Map<string, number>()
  let disabled = 0
  let functions = 0
  let privateCount = 0

  for (const snippet of snippets) {
    types.set(snippet.type, (types.get(snippet.type) ?? 0) + 1)
    if (snippet.enable === false) disabled += 1
    if (snippet.private) privateCount += 1
    if (snippet.type === SnippetType.Function) functions += 1
  }

  for (const node of treeNodes) {
    if (node.kind === 'folder') {
      if (node.count > 0) folders.set(node.path, node.count)
    } else {
      folders.set(
        SNIPPET_ROOT_BUCKET,
        (folders.get(SNIPPET_ROOT_BUCKET) ?? 0) + 1,
      )
    }
  }

  const recent = snippets
    .filter((snippet) => timestampOf(snippet) > 0)
    .sort((a, b) => timestampOf(b) - timestampOf(a))
    .slice(0, RECENT_LIMIT)

  return {
    byFolder: sortBuckets(folders).slice(0, BUCKET_LIMIT),
    byType: sortBuckets(types),
    disabled,
    folders: countFolders(treeNodes),
    functions,
    privateCount,
    recent,
    total: snippets.length,
  }
}
