import { act, createElement } from 'react'
import type { Root } from 'react-dom/client'
import { createRoot } from 'react-dom/client'
import { createMemoryRouter, Outlet, RouterProvider } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { useUnsavedGuard } from '~/hooks/use-unsaved-guard'
import { I18nProvider } from '~/i18n'
import { ModalRoot } from '~/ui/feedback/modal-imperative'

let container: HTMLDivElement
let root: Root

const state = {
  dirty: true,
  onSave: undefined as undefined | (() => Promise<boolean>),
  onDiscard: undefined as undefined | (() => void),
  markSaved: undefined as undefined | (() => void),
}

function Editor() {
  const guard = useUnsavedGuard(state.dirty, {
    onDiscard: state.onDiscard,
    onSave: state.onSave,
  })
  state.markSaved = guard.markSaved
  return createElement('p', null, 'editor')
}

function mount() {
  const router = createMemoryRouter(
    [
      {
        element: createElement(
          I18nProvider,
          null,
          createElement(Outlet),
          createElement(ModalRoot),
        ),
        children: [
          { path: '/setting/site', element: createElement(Editor) },
          { path: '/setting/user', element: createElement('p', null, 'user') },
        ],
      },
    ],
    { initialEntries: ['/setting/site'] },
  )
  act(() => {
    root.render(createElement(RouterProvider, { router }))
  })
  return router
}

async function flush() {
  await act(async () => {
    await new Promise((r) => setTimeout(r, 0))
  })
}

function clickButton(label: string) {
  const button = [...document.querySelectorAll('button')].find(
    (b) => b.textContent === label,
  )
  if (!button) throw new Error(`no button ${label}`)
  act(() => button.click())
}

beforeEach(() => {
  container = document.createElement('div')
  document.body.append(container)
  root = createRoot(container)
  state.dirty = true
  state.onSave = undefined
  state.onDiscard = undefined
})

afterEach(() => {
  act(() => root.unmount())
  container.remove()
  document.body.innerHTML = ''
})

describe('useUnsavedGuard', () => {
  it('lets navigation through when nothing is dirty', async () => {
    state.dirty = false
    const router = mount()
    await act(() => router.navigate('/setting/user'))
    expect(router.state.location.pathname).toBe('/setting/user')
  })

  it('holds navigation while dirty and stays put on cancel', async () => {
    const router = mount()
    await act(() => router.navigate('/setting/user'))
    await flush()
    expect(router.state.location.pathname).toBe('/setting/site')
    clickButton('取消')
    await flush()
    expect(router.state.location.pathname).toBe('/setting/site')
  })

  it('runs onDiscard before proceeding', async () => {
    const order: string[] = []
    state.onDiscard = vi.fn(() => {
      order.push('discard')
    })
    const router = mount()
    router.subscribe((next) => {
      if (next.location.pathname === '/setting/user') order.push('navigated')
    })
    await act(() => router.navigate('/setting/user'))
    await flush()
    clickButton('放弃修改')
    await flush()
    expect(order).toEqual(['discard', 'navigated'])
  })

  it('proceeds after discarding', async () => {
    const router = mount()
    await act(() => router.navigate('/setting/user'))
    await flush()
    clickButton('放弃修改')
    await flush()
    expect(router.state.location.pathname).toBe('/setting/user')
  })

  it('saves first and proceeds only when the save succeeds', async () => {
    state.onSave = vi.fn().mockResolvedValue(true)
    const router = mount()
    await act(() => router.navigate('/setting/user'))
    await flush()
    clickButton('保存并继续')
    await flush()
    expect(state.onSave).toHaveBeenCalledTimes(1)
    expect(router.state.location.pathname).toBe('/setting/user')
  })

  it('settles quietly when the save itself navigated away', async () => {
    const rejections: unknown[] = []
    const onRejection = (reason: unknown) => rejections.push(reason)
    process.on('unhandledRejection', onRejection)
    const router = mount()
    state.onSave = vi.fn(async () => {
      state.markSaved!()
      await router.navigate('/setting/user?saved=1')
      return true
    })
    act(() => root.render(createElement(RouterProvider, { router })))
    await act(() => router.navigate('/setting/user'))
    await flush()
    clickButton('保存并继续')
    await flush()
    await flush()
    process.off('unhandledRejection', onRejection)
    expect(rejections).toEqual([])
    expect(router.state.location.pathname).toBe('/setting/user')
  })

  it('stays when the save fails', async () => {
    state.onSave = vi.fn().mockResolvedValue(false)
    const router = mount()
    await act(() => router.navigate('/setting/user'))
    await flush()
    clickButton('保存并继续')
    await flush()
    expect(router.state.location.pathname).toBe('/setting/site')
  })

  it('lets a navigation fired right after a save through before re-render', async () => {
    const router = mount()
    act(() => {
      state.markSaved!()
      void router.navigate('/setting/user')
    })
    await flush()
    expect(router.state.location.pathname).toBe('/setting/user')
  })

  it('asks the browser before unloading only while dirty', () => {
    mount()
    const dirtyEvent = new Event('beforeunload', { cancelable: true })
    window.dispatchEvent(dirtyEvent)
    expect(dirtyEvent.defaultPrevented).toBe(true)

    act(() => root.unmount())
    root = createRoot(container)
    state.dirty = false
    mount()
    const cleanEvent = new Event('beforeunload', { cancelable: true })
    window.dispatchEvent(cleanEvent)
    expect(cleanEvent.defaultPrevented).toBe(false)
  })
})
