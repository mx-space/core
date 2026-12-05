import { act, createElement } from 'react'
import type { Root } from 'react-dom/client'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import type { WebhookTestResult } from '~/api/webhooks'
import { I18nProvider } from '~/i18n'

import { WebhookTestOutcome } from './WebhookTestOutcome'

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

function render(result: WebhookTestResult) {
  act(() => {
    root.render(
      createElement(
        I18nProvider,
        null,
        createElement(WebhookTestOutcome, { result }),
      ),
    )
  })
}

const base = { durationMs: 42, eventId: 'evt_1', status: 200, success: true }

describe('WebhookTestOutcome', () => {
  it('shows the status, the duration and the response excerpt', () => {
    render({ ...base, responseExcerpt: '{"ok":true}' })
    expect(container.textContent).toContain('200')
    expect(container.textContent).toContain('42')
    const excerpt = container.querySelector('pre')
    expect(excerpt?.textContent).toBe('{"ok":true}')
    expect(excerpt?.className).toContain('font-mono')
    expect(excerpt?.className).toContain('overflow-auto')
  })

  it('shows the excerpt of a rejected delivery', () => {
    render({
      ...base,
      responseExcerpt: 'bad payload',
      status: 422,
      success: false,
    })
    expect(container.querySelector('pre')?.textContent).toBe('bad payload')
  })

  it('renders no excerpt block when the body was empty', () => {
    render(base)
    expect(container.querySelector('pre')).toBeNull()
  })
})
