import { act, createElement } from 'react'
import type { Root } from 'react-dom/client'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { I18nProvider } from '~/i18n'
import { fieldsDialog } from '~/ui/feedback/fields-dialog'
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

async function flush() {
  await act(async () => {
    await new Promise((r) => setTimeout(r, 0))
  })
}

function field(name: string) {
  return document.querySelector(`[name="${name}"]`) as
    HTMLInputElement | HTMLTextAreaElement
}

function typeInto(el: HTMLInputElement | HTMLTextAreaElement, value: string) {
  const proto =
    el instanceof HTMLTextAreaElement
      ? HTMLTextAreaElement.prototype
      : HTMLInputElement.prototype
  const setter = Object.getOwnPropertyDescriptor(proto, 'value')!.set!
  act(() => {
    setter.call(el, value)
    el.dispatchEvent(new Event('input', { bubbles: true }))
  })
}

function button(label: string) {
  return [...document.querySelectorAll('button')].findLast(
    (b) => b.textContent === label,
  ) as HTMLButtonElement
}

describe('fieldsDialog', () => {
  it('prefills fields and resolves the edited values', async () => {
    let result: Record<string, string> | null | undefined
    await act(async () => {
      void fieldsDialog({
        confirmText: '保存',
        fields: [
          {
            defaultValue: 'Old title',
            label: '标题',
            name: 'title',
            required: true,
          },
          {
            defaultValue: 'Body',
            label: '正文',
            multiline: true,
            name: 'text',
          },
        ],
        title: '编辑翻译',
      }).then((value) => {
        result = value
      })
    })
    await flush()

    expect(field('title').value).toBe('Old title')
    expect(field('text').value).toBe('Body')
    typeInto(field('title'), 'New title')
    act(() => button('保存').click())
    await flush()
    expect(result).toEqual({ text: 'Body', title: 'New title' })
  })

  it('blocks saving while a required field is blank', async () => {
    await act(async () => {
      void fieldsDialog({
        confirmText: '保存',
        fields: [
          { defaultValue: 'x', label: '标题', name: 'title', required: true },
        ],
        title: '编辑',
      })
    })
    await flush()
    typeInto(field('title'), '   ')
    expect(button('保存').disabled).toBe(true)
  })

  it('resolves null on cancel', async () => {
    let result: Record<string, string> | null | undefined
    await act(async () => {
      void fieldsDialog({
        confirmText: '保存',
        fields: [{ defaultValue: 'x', label: '标题', name: 'title' }],
        title: '编辑',
      }).then((value) => {
        result = value
      })
    })
    await flush()
    act(() => button('取消').click())
    await flush()
    expect(result).toBeNull()
  })
})
