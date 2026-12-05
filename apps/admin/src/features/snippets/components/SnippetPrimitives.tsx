import { Loader2, X } from 'lucide-react'
import type { ReactNode } from 'react'

import { Scroll } from '~/ui/primitives/scroll'

export function Field(props: { children: ReactNode; label: string }) {
  return (
    <div className="grid gap-1.5 text-sm">
      <span className="text-xs font-medium text-fg-subtle">{props.label}</span>
      {props.children}
    </div>
  )
}

export function Modal(props: {
  children: ReactNode
  onClose: () => void
  open: boolean
  title: string
}) {
  if (!props.open) return null

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
      <div className="flex max-h-[90svh] w-full max-w-3xl flex-col overflow-hidden rounded border border-border bg-surface-overlay shadow-xl">
        <div className="flex items-center justify-between border-b border-border px-5 py-4">
          <h2 className="text-base font-semibold text-fg">{props.title}</h2>
          <button
            className="rounded p-1 text-fg-subtle hover:bg-surface-inset hover:text-fg"
            onClick={props.onClose}
            type="button"
          >
            <X aria-hidden="true" className="size-5" />
          </button>
        </div>
        <Scroll className="flex-1" innerClassName="p-5">
          {props.children}
        </Scroll>
      </div>
    </div>
  )
}

export function SidePanel(props: {
  children: ReactNode
  onClose: () => void
  open: boolean
  title: string
}) {
  if (!props.open) return null

  return (
    <div className="fixed inset-0 z-50">
      <button
        className="absolute inset-0 bg-black/40"
        onClick={props.onClose}
        type="button"
      />
      <aside className="absolute right-0 top-0 flex h-full w-full max-w-2xl flex-col border-l border-border bg-surface-overlay shadow-xl">
        <div className="flex shrink-0 items-center justify-between border-b border-border px-5 py-4">
          <h2 className="text-base font-semibold text-fg">{props.title}</h2>
          <button
            className="rounded p-1 text-fg-subtle hover:bg-surface-inset hover:text-fg"
            onClick={props.onClose}
            type="button"
          >
            <X aria-hidden="true" className="size-5" />
          </button>
        </div>
        <div className="min-h-0 flex-1 p-5">{props.children}</div>
      </aside>
    </div>
  )
}

export function InlineLoading(props: { label: string }) {
  return (
    <span className="inline-flex items-center gap-2 text-sm text-fg-subtle">
      <Loader2 aria-hidden="true" className="size-4 animate-spin" />
      {props.label}
    </span>
  )
}
