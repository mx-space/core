import { act, createElement } from 'react'
import type { Root } from 'react-dom/client'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type { ImagePreset } from '~/api/ai-image'
import { I18nProvider } from '~/i18n'

import { CoverPresetPicker } from './CoverPresetPicker'

const PRESETS: ImagePreset[] = [
  {
    defaultAspectRatio: '16:9',
    id: 'signal-geometry',
    label: 'Signal Geometry',
  },
  { defaultAspectRatio: '16:9', id: 'ink-field', label: 'Ink Field' },
  { defaultAspectRatio: '16:9', id: 'future-style', label: 'Future Style' },
]

let container: HTMLDivElement
let root: Root

beforeEach(() => {
  container = document.createElement('div')
  document.body.append(container)
  root = createRoot(container)
})

afterEach(() => {
  act(() => root.unmount())
  container.remove()
})

function render(props: Partial<Parameters<typeof CoverPresetPicker>[0]> = {}) {
  const setPresetId = vi.fn()
  act(() => {
    root.render(
      createElement(
        I18nProvider,
        null,
        createElement(CoverPresetPicker, {
          mode: 'preset',
          presetId: 'ink-field',
          presets: PRESETS,
          presetsLoading: false,
          setPresetId,
          ...props,
        }),
      ),
    )
  })
  return { setPresetId }
}

const cards = () => [
  ...container.querySelectorAll<HTMLButtonElement>('button[data-preset-id]'),
]

describe('CoverPresetPicker', () => {
  it('renders one card per preset and marks the selected one', () => {
    render()
    expect(cards().map((card) => card.dataset.presetId)).toEqual([
      'signal-geometry',
      'ink-field',
      'future-style',
    ])
    expect(cards().map((card) => card.getAttribute('aria-pressed'))).toEqual([
      'false',
      'true',
      'false',
    ])
  })

  it('shows a sample image for known presets and a placeholder for unknown ones', () => {
    render()
    const [signal, ink, future] = cards()
    expect(signal.querySelector('img')).not.toBeNull()
    expect(ink.querySelector('img')).not.toBeNull()
    expect(future.querySelector('img')).toBeNull()
    expect(future.textContent).toContain('Future Style')
  })

  it('shows the description of the selected preset only', () => {
    render()
    const hint = container.querySelector('[data-preset-description]')
    expect(hint?.textContent?.length).toBeGreaterThan(0)
    render({ presetId: 'future-style' })
    expect(container.querySelector('[data-preset-description]')).toBeNull()
  })

  it('selects a preset on click', () => {
    const { setPresetId } = render()
    act(() => cards()[0].click())
    expect(setPresetId).toHaveBeenCalledWith('signal-geometry')
  })

  it('disables every card in manual mode', () => {
    render({ mode: 'manual' })
    expect(cards().every((card) => card.disabled)).toBe(true)
    expect(
      cards().every((card) => card.getAttribute('aria-pressed') === 'false'),
    ).toBe(true)
  })
})
