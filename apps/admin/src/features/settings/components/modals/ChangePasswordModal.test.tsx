import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MotionGlobalConfig } from 'motion/react'
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, expect, it } from 'vitest'

import { I18nProvider } from '~/i18n'
import { ModalRoot } from '~/ui/feedback/modal-imperative'
import { FloatLayerProvider } from '~/ui/overlay/floating-layer'

import { presentChangePassword } from './ChangePasswordModal'

let root: Root
let queryClient: QueryClient

beforeEach(() => {
  MotionGlobalConfig.skipAnimations = true
  queryClient = new QueryClient()
  const container = document.createElement('div')
  document.body.append(container)
  root = createRoot(container)
})

afterEach(() => {
  act(() => root.unmount())
  queryClient.clear()
  document.body.innerHTML = ''
  MotionGlobalConfig.skipAnimations = false
})

it('renders outside a router, as ModalRoot does in the app shell', async () => {
  await act(async () =>
    root.render(
      <QueryClientProvider client={queryClient}>
        <FloatLayerProvider>
          <I18nProvider>
            <ModalRoot />
          </I18nProvider>
        </FloatLayerProvider>
      </QueryClientProvider>,
    ),
  )

  await act(async () => {
    void presentChangePassword({ onLoggedOut: () => {} })
  })

  expect(document.querySelectorAll('input[type="password"]')).toHaveLength(3)
})
