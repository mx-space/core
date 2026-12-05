import { act, createElement } from 'react'
import type { Root } from 'react-dom/client'
import { createRoot } from 'react-dom/client'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { MasterDetailShell } from './master-detail-shell'

let root: Root
let container: HTMLDivElement

beforeEach(() => {
  vi.stubGlobal(
    'matchMedia',
    vi.fn(() => ({
      addEventListener: vi.fn(),
      matches: true,
      removeEventListener: vi.fn(),
    })),
  )
  container = document.createElement('div')
  document.body.append(container)
  root = createRoot(container)
})

afterEach(() => {
  act(() => root.unmount())
  container.remove()
  vi.unstubAllGlobals()
})

function render(empty: boolean) {
  const router = createMemoryRouter([
    {
      element: createElement(MasterDetailShell, {
        empty: empty ? createElement('p', null, 'No webhooks yet') : undefined,
        emptyDetail: createElement('p', null, 'Pick a webhook'),
        list: createElement('p', null, 'list body'),
      }),
      path: '/',
    },
  ])
  act(() => root.render(createElement(RouterProvider, { router })))
}

describe('MasterDetailShell empty mode', () => {
  it('renders the empty state across the whole width without a detail pane', () => {
    render(true)
    expect(container.textContent).toContain('No webhooks yet')
    expect(container.textContent).not.toContain('Pick a webhook')
    expect(container.textContent).not.toContain('list body')
  })

  it('keeps the split layout when there is data', () => {
    render(false)
    expect(container.textContent).toContain('list body')
    expect(container.textContent).toContain('Pick a webhook')
  })
})
