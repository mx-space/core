import { act, createElement } from 'react'
import type { Root } from 'react-dom/client'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import type { Subscriber } from '~/api/subscribe'

import { useSubscriberSelection } from './use-subscriber-selection'

type Selection = ReturnType<typeof useSubscriberSelection>

let container: HTMLDivElement
let root: Root
let selection: Selection

function subscriber(id: string): Subscriber {
  return {
    cancelToken: '',
    createdAt: '',
    email: `${id}@x.com`,
    id,
    subscribe: 1,
    verified: true,
  }
}

const page1 = ['a', 'b', 'c'].map(subscriber)
const page2 = ['d', 'e', 'f'].map(subscriber)

function Harness(props: { page: Subscriber[]; search: string }) {
  selection = useSubscriberSelection({
    matchingCount: 6,
    pageSubscribers: props.page,
    search: props.search,
  })
  return null
}

function show(page: Subscriber[], search = '') {
  act(() => root.render(createElement(Harness, { page, search })))
}

beforeEach(() => {
  container = document.createElement('div')
  root = createRoot(container)
})

afterEach(() => {
  act(() => root.unmount())
})

describe('useSubscriberSelection', () => {
  it('deletes exactly the confirmed set when picks span pages', () => {
    show(page1)
    act(() => selection.toggleAll())
    show(page2)
    act(() => selection.toggle(page2[0], true))
    act(() => selection.toggle(page2[1], true))

    expect(selection.selectedCount).toBe(5)
    expect(selection.buildRequest()).toEqual({
      emails: ['a@x.com', 'b@x.com', 'c@x.com', 'd@x.com', 'e@x.com'],
    })
  })

  it('selecting a whole page keeps picks from other pages', () => {
    show(page1)
    act(() => selection.toggle(page1[0], true))
    show(page2)
    act(() => selection.toggleAll())

    expect(selection.selectedCount).toBe(4)
    expect(selection.buildRequest()).toEqual({
      emails: ['a@x.com', 'd@x.com', 'e@x.com', 'f@x.com'],
    })
    act(() => selection.toggleAll())
    expect(selection.buildRequest()).toEqual({ emails: ['a@x.com'] })
  })

  it('clears the selection when the search changes', () => {
    show(page1)
    act(() => selection.toggle(page1[0], true))
    show(page1, 'gmail')

    expect(selection.selectedCount).toBe(0)
    expect(selection.buildRequest()).toBeNull()
  })
})
