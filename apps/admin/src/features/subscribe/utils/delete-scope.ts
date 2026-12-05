import type { UnsubscribeRequest } from '~/api/subscribe'

export function buildUnsubscribeRequest(input: {
  allMatching: boolean
  emails: string[]
  search: string
}): UnsubscribeRequest | null {
  const search = input.search.trim()
  if (input.allMatching) return search ? { all: true, search } : { all: true }
  if (input.emails.length === 0) return null
  return { emails: input.emails }
}
