import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, useState } from 'react'
import type { Root } from 'react-dom/client'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { UI_LOCALE_STORAGE_KEY } from '~/constants/keys'
import { I18nProvider } from '~/i18n'

import type { TtsLangVoice } from './TtsVoiceByLangField'
import { TtsVoiceByLangField } from './TtsVoiceByLangField'

function setInputValue(input: HTMLInputElement, value: string) {
  const setter = Object.getOwnPropertyDescriptor(
    window.HTMLInputElement.prototype,
    'value',
  )?.set
  setter?.call(input, value)
  input.dispatchEvent(new Event('input', { bubbles: true }))
}

const query = <T extends Element>(selector: string) =>
  document.querySelector<T>(selector)

let container: HTMLDivElement
let queryClient: QueryClient
let root: Root

beforeEach(() => {
  localStorage.setItem(UI_LOCALE_STORAGE_KEY, 'zh-CN')
  container = document.createElement('div')
  document.body.append(container)
  queryClient = new QueryClient()
  root = createRoot(container)
})

afterEach(() => {
  act(() => root.unmount())
  queryClient.clear()
  document.body.innerHTML = ''
  localStorage.removeItem(UI_LOCALE_STORAGE_KEY)
})

describe('TtsVoiceByLangField', () => {
  it('adds, edits and removes per-language voices', async () => {
    const onChange = vi.fn()

    function FieldHarness() {
      const [value, setValue] = useState<TtsLangVoice[]>([
        { lang: 'en-US', voice: 'nova' },
      ])
      return (
        <TtsVoiceByLangField
          model="gpt-4o-mini-tts"
          onChange={(next) => {
            setValue(next)
            onChange(next)
          }}
          providerId="openai"
          value={value}
        />
      )
    }

    await act(async () => {
      root.render(
        <QueryClientProvider client={queryClient}>
          <I18nProvider>
            <FieldHarness />
          </I18nProvider>
        </QueryClientProvider>,
      )
    })

    expect(query<HTMLInputElement>('input[aria-label="en-US"]')?.value).toBe(
      'nova',
    )

    const draft = query<HTMLInputElement>('input[aria-label="添加语言"]')
    expect(draft).not.toBeNull()
    await act(async () => setInputValue(draft!, 'ja'))
    const addButton = Array.from(
      document.querySelectorAll<HTMLButtonElement>('button'),
    ).find((button) => button.textContent === '新增')
    await act(async () => addButton?.click())

    expect(onChange).toHaveBeenLastCalledWith([
      { lang: 'en-US', voice: 'nova' },
      { lang: 'ja-JP', voice: '' },
    ])

    const jaInput = query<HTMLInputElement>('input[aria-label="ja-JP"]')
    expect(jaInput).not.toBeNull()
    await act(async () => setInputValue(jaInput!, 'shimmer'))

    expect(onChange).toHaveBeenLastCalledWith([
      { lang: 'en-US', voice: 'nova' },
      { lang: 'ja-JP', voice: 'shimmer' },
    ])

    await act(async () =>
      query<HTMLButtonElement>('button[aria-label="删除 en-US"]')?.click(),
    )

    expect(onChange).toHaveBeenLastCalledWith([
      { lang: 'ja-JP', voice: 'shimmer' },
    ])
    expect(query('input[aria-label="en-US"]')).toBeNull()
  })
})
