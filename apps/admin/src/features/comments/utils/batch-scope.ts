import type { CommentListScope, SelectAllScope } from '~/api/comments'

export function buildSelectAllScope(scope: CommentListScope): SelectAllScope {
  const result: SelectAllScope = { all: true, tab: scope.tab }
  if (scope.author) result.author = scope.author
  if (scope.refId) result.refId = scope.refId
  if (scope.refType) result.refType = scope.refType
  if (scope.search) result.search = scope.search
  return result
}
