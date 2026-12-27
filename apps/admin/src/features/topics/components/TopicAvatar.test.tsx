import { act, createElement } from 'react'
import type { Root } from 'react-dom/client'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type { TopicModel } from '~/models/topic'

import { TopicAvatar } from './TopicAvatar'

vi.mock('~/i18n', () => ({ useI18n: () => ({ t: (key: string) => key }) }))

const topic = {
  icon: 'https://example.invalid/broken.png',
  name: 'Travel',
} as TopicModel

describe('TopicAvatar', () => {
  let container: HTMLDivElement
  let root: Root

  beforeEach(() => {
    ;(
      globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
    ).IS_REACT_ACT_ENVIRONMENT = true
    container = document.createElement('div')
    document.body.append(container)
    root = createRoot(container)
  })

  afterEach(() => {
    act(() => root.unmount())
    container.remove()
  })

  it('falls back to the initial when the icon fails to load', () => {
    act(() => root.render(createElement(TopicAvatar, { topic })))
    const img = container.querySelector('img')
    expect(img).not.toBeNull()

    act(() => {
      img!.dispatchEvent(new Event('error'))
    })

    expect(container.querySelector('img')).toBeNull()
    expect(container.textContent).toBe('Tr')
  })
})
