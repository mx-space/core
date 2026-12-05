import { useEffect, useRef, useState } from 'react'

import type { Subscriber } from '~/api/subscribe'

import { buildUnsubscribeRequest } from '../utils/delete-scope'

export function useSubscriberSelection(input: {
  matchingCount: number
  pageSubscribers: Subscriber[]
  search: string
}) {
  const { matchingCount, pageSubscribers, search } = input
  const [selected, setSelected] = useState<ReadonlyMap<string, string>>(
    () => new Map(),
  )
  const [allMatching, setAllMatching] = useState(false)

  const previousSearchRef = useRef(search)
  useEffect(() => {
    if (previousSearchRef.current === search) return
    previousSearchRef.current = search
    setSelected(new Map())
    setAllMatching(false)
  }, [search])

  const isAllSelected =
    pageSubscribers.length > 0 &&
    pageSubscribers.every((subscriber) => selected.has(subscriber.id))
  const selectedCount = allMatching ? matchingCount : selected.size
  const canSelectAllMatching =
    isAllSelected && !allMatching && matchingCount > selected.size

  const clear = () => {
    setSelected(new Map())
    setAllMatching(false)
  }

  const toggle = (subscriber: Subscriber, checked: boolean) => {
    setAllMatching(false)
    setSelected((current) => {
      const next = new Map(current)
      if (checked) next.set(subscriber.id, subscriber.email)
      else next.delete(subscriber.id)
      return next
    })
  }

  const toggleAll = () => {
    setAllMatching(false)
    setSelected((current) => {
      const next = new Map(current)
      for (const subscriber of pageSubscribers) {
        if (isAllSelected) next.delete(subscriber.id)
        else next.set(subscriber.id, subscriber.email)
      }
      return next
    })
  }

  const buildRequest = () =>
    buildUnsubscribeRequest({
      allMatching,
      emails: [...selected.values()],
      search,
    })

  return {
    allMatching,
    buildRequest,
    canSelectAllMatching,
    clear,
    isAllSelected,
    isSelected: (subscriber: Subscriber) =>
      allMatching || selected.has(subscriber.id),
    selectAllMatching: () => setAllMatching(true),
    selectedCount,
    toggle,
    toggleAll,
  }
}
