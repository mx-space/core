import { act, createElement } from 'react'
import type { Root } from 'react-dom/client'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { I18nProvider } from '~/i18n'
import { confirmDialog } from '~/ui/feedback/confirm'
import { ModalRoot } from '~/ui/feedback/modal-imperative'

let container: HTMLDivElement
let root: Root

beforeEach(() => {
  container = document.createElement('div')
  document.body.append(container)
  root = createRoot(container)
  act(() => {
    root.render(createElement(I18nProvider, null, createElement(ModalRoot)))
  })
})

afterEach(() => {
  act(() => root.unmount())
  container.remove()
  document.body.innerHTML = ''
})

function confirmButton() {
  const buttons = [...document.querySelectorAll('button')]
  return buttons.find((b) => b.textContent === '回滚') as HTMLButtonElement
}

function typeInto(input: HTMLInputElement, value: string) {
  const setter = Object.getOwnPropertyDescriptor(
    HTMLInputElement.prototype,
    'value',
  )!.set!
  act(() => {
    setter.call(input, value)
    input.dispatchEvent(new Event('input', { bubbles: true }))
  })
}

async function flush() {
  await act(async () => {
    await new Promise((r) => setTimeout(r, 0))
  })
}

describe('confirmDialog requireText', () => {
  it('keeps confirm disabled until the exact text is typed, then resolves true', async () => {
    let result: boolean | undefined
    await act(async () => {
      void confirmDialog({
        title: '回滚到此备份？',
        confirmText: '回滚',
        destructive: true,
        requireText: 'backup-2026-12-04.zip',
      }).then((ok) => {
        result = ok
      })
    })
    await flush()

    const input = document.querySelector(
      'input[data-confirm-input]',
    ) as HTMLInputElement
    expect(input).not.toBeNull()
    expect(confirmButton().disabled).toBe(true)

    typeInto(input, 'backup-2026-12')
    expect(confirmButton().disabled).toBe(true)

    typeInto(input, 'backup-2026-12-04.zip')
    expect(confirmButton().disabled).toBe(false)

    act(() => confirmButton().click())
    await flush()
    expect(result).toBe(true)
  })

  it('renders no input and an enabled confirm without requireText', async () => {
    await act(async () => {
      void confirmDialog({ title: '删除？', confirmText: '回滚' })
    })
    await flush()
    expect(document.querySelector('input[data-confirm-input]')).toBeNull()
    expect(confirmButton().disabled).toBe(false)
  })
})
