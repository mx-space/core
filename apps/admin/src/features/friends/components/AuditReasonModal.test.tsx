import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { ComponentType, ReactNode } from 'react'
import { act, createElement } from 'react'
import type { Root } from 'react-dom/client'
import { createRoot } from 'react-dom/client'
import { toast } from 'sonner'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { auditLinkWithReason, updateLinkState } from '~/api/links'
import { resetAllCollections } from '~/data/resource/collection'
import { links } from '~/data/resources/link'
import { I18nProvider } from '~/i18n'
import { zhCN } from '~/i18n/resources/zh-CN'
import type { LinkModel } from '~/models/link'
import { LinkState, LinkType } from '~/models/link'
import { present } from '~/ui/feedback/modal-imperative'

import { presentAuditReason } from './AuditReasonModal'

const modal = vi.hoisted(() => ({ close: vi.fn(), dismiss: vi.fn() }))

vi.mock('sonner', () => ({
  toast: Object.assign(vi.fn(), {
    dismiss: vi.fn(),
    error: vi.fn(),
    success: vi.fn(),
    warning: vi.fn(),
  }),
}))

vi.mock('~/api/links', async (importOriginal) => ({
  ...(await importOriginal<typeof import('~/api/links')>()),
  auditLinkWithReason: vi.fn(async () => undefined),
  updateLinkState: vi.fn(async () => undefined),
}))

vi.mock('~/ui/feedback/modal', () => ({
  ModalFooter: (props: { children: ReactNode }) =>
    createElement('footer', null, props.children),
  ModalHeader: (props: { title: string }) =>
    createElement('h2', null, props.title),
}))

vi.mock('~/ui/feedback/modal-imperative', () => ({
  present: vi.fn(() => Promise.resolve(true)),
  useModal: () => modal,
}))

function link(id: string): LinkModel {
  return {
    avatar: '',
    createdAt: '2026-12-12T00:00:00.000Z',
    description: '',
    email: `${id}@example.com`,
    hide: false,
    id,
    name: `name-${id}`,
    state: LinkState.Audit,
    type: LinkType.Friend,
    url: `https://${id}.example`,
  }
}

let root: Root
let container: HTMLDivElement

async function flush() {
  for (let index = 0; index < 6; index += 1) {
    await act(async () => {
      await Promise.resolve()
    })
  }
}

async function mount(targets: LinkModel[]) {
  targets.forEach((target) => links.upsert(target))
  void presentAuditReason(targets, LinkState.Reject)
  const [Component, props] = vi.mocked(present).mock.calls.at(-1) as [
    ComponentType<any>,
    object,
  ]
  const queryClient = new QueryClient()
  await act(async () => {
    root.render(
      createElement(
        QueryClientProvider,
        { client: queryClient },
        createElement(I18nProvider, null, createElement(Component, props)),
      ),
    )
  })
}

function typeReason(value: string) {
  const textarea = container.querySelector('textarea')!
  const setter = Object.getOwnPropertyDescriptor(
    HTMLTextAreaElement.prototype,
    'value',
  )!.set!
  act(() => {
    setter.call(textarea, value)
    textarea.dispatchEvent(new Event('input', { bubbles: true }))
  })
}

async function clickButton(label: string) {
  const button = Array.from(container.querySelectorAll('button')).find(
    (node) => node.textContent?.trim() === label,
  )
  if (!button) throw new Error(`button ${label} not found`)
  await act(async () => button.click())
  await flush()
}

async function toggleNotify() {
  const label = Array.from(container.querySelectorAll('label')).find(
    (node) => node.textContent?.trim() === zhCN['friends.audit.notify'],
  )
  if (!label) throw new Error('notify toggle not found')
  await act(async () => label.click())
}

beforeEach(() => {
  container = document.createElement('div')
  document.body.append(container)
  root = createRoot(container)
})

afterEach(() => {
  act(() => root.unmount())
  container.remove()
  resetAllCollections()
  vi.clearAllMocks()
})

describe('audit reason dialog', () => {
  it('emails the same reason to every link by default', async () => {
    await mount([link('l1'), link('l2')])
    typeReason('spam')
    await clickButton(zhCN['friends.audit.send'])

    expect(vi.mocked(auditLinkWithReason).mock.calls).toEqual([
      ['l1', { reason: 'spam', state: LinkState.Reject }],
      ['l2', { reason: 'spam', state: LinkState.Reject }],
    ])
    expect(updateLinkState).not.toHaveBeenCalled()
    expect(modal.close).toHaveBeenCalledWith(true)
  })

  it('only changes state when notification is turned off', async () => {
    await mount([link('l1')])
    await toggleNotify()
    expect(container.querySelector('textarea')).toBeNull()
    await clickButton(zhCN['common.confirm'])

    expect(vi.mocked(updateLinkState).mock.calls).toEqual([
      ['l1', LinkState.Reject],
    ])
    expect(auditLinkWithReason).not.toHaveBeenCalled()
    expect(modal.close).toHaveBeenCalledWith(true)
  })

  it('reports partial failure and still closes when some links succeed', async () => {
    vi.mocked(updateLinkState)
      .mockResolvedValueOnce(undefined)
      .mockRejectedValueOnce(new Error('boom'))
    await mount([link('l1'), link('l2')])
    await toggleNotify()
    await clickButton(zhCN['common.confirm'])

    expect(toast.warning).toHaveBeenCalledWith('完成：成功 1，失败 1')
    expect(modal.close).toHaveBeenCalledWith(true)
  })
})
