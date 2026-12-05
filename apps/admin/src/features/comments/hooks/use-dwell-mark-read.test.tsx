import { act, createElement } from 'react'
import type { Root } from 'react-dom/client'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type { CommentModel } from '~/models/comment'
import { CommentState } from '~/models/comment'

import { useDwellMarkRead } from './use-dwell-mark-read'

let root: Root
let container: HTMLDivElement

beforeEach(() => {
  vi.useFakeTimers()
  container = document.createElement('div')
  document.body.append(container)
  root = createRoot(container)
})

afterEach(() => {
  act(() => root.unmount())
  container.remove()
  vi.useRealTimers()
})

let seq = 0
function uid(id: string) {
  return `${id}-${seq}`
}

beforeEach(() => {
  seq += 1
})

function comment(id: string, patch: Partial<CommentModel> = {}) {
  return { id: uid(id), state: CommentState.Unread, ...patch } as CommentModel
}

function show(
  current: CommentModel | undefined,
  markRead: (id: string) => void,
) {
  function Probe() {
    useDwellMarkRead(current, markRead)
    return null
  }
  act(() => root.render(createElement(Probe)))
}

describe('useDwellMarkRead', () => {
  it('does not mark a comment the reader moved past within a second', () => {
    const markRead = vi.fn()
    show(comment('a'), markRead)
    act(() => vi.advanceTimersByTime(600))
    show(comment('b'), markRead)
    act(() => vi.advanceTimersByTime(600))
    show(comment('c'), markRead)
    expect(markRead).not.toHaveBeenCalled()
  })

  it('marks once after the reader stays for a second', () => {
    const markRead = vi.fn()
    show(comment('a'), markRead)
    act(() => vi.advanceTimersByTime(1000))
    show(comment('a'), markRead)
    act(() => vi.advanceTimersByTime(5000))
    expect(markRead).toHaveBeenCalledTimes(1)
    expect(markRead).toHaveBeenCalledWith(uid('a'))
  })

  it('leaves read and held-for-review comments alone', () => {
    const markRead = vi.fn()
    show(comment('a', { state: CommentState.Read }), markRead)
    act(() => vi.advanceTimersByTime(1500))
    show(comment('b', { moderationStatus: 'pending' }), markRead)
    act(() => vi.advanceTimersByTime(1500))
    expect(markRead).not.toHaveBeenCalled()
  })
})
