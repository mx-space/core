import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { describe, expect, it } from 'vitest'

import { LegacyStaticRedirect } from '~/lib/legacy-redirects'

import redirects from './redirects'

function landAt(from: string, url: string) {
  const entry = redirects.find((item) => item.from === from)
  if (!entry?.to) throw new Error(`no static redirect from ${from}`)
  const router = createMemoryRouter(
    [
      { element: <LegacyStaticRedirect to={entry.to} />, path: from },
      { element: null, path: '*' },
    ],
    { initialEntries: [url] },
  )
  const container = document.createElement('div')
  const root = createRoot(container)
  act(() => root.render(<RouterProvider router={router} />))
  const { pathname, search } = router.state.location
  act(() => root.unmount())
  return new URL(`${pathname}${search}`, 'http://x')
}

describe('legacy redirects', () => {
  it('sends the old insights page to the content tab of analytics', () => {
    const landed = landAt('/insights', '/insights?from=bookmark')
    expect(landed.pathname).toBe('/analyze')
    expect(landed.searchParams.get('tab')).toBe('content')
    expect(landed.searchParams.get('from')).toBe('bookmark')
  })

  it('sends the AI root to the assets page', () => {
    expect(landAt('/ai', '/ai').pathname).toBe('/ai/overview')
  })
})
