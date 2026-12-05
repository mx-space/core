import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const shown: Array<{ action?: { label: string; onClick: () => void } }> = []

vi.mock('sonner', () => ({
  toast: Object.assign(
    (_message: unknown, options: (typeof shown)[number]) => {
      shown.push(options)
      return shown.length
    },
    { dismiss: vi.fn() },
  ),
}))

const { toastUndo } = await import('~/ui/feedback/toast-undo')

beforeEach(() => {
  vi.useFakeTimers()
  shown.length = 0
})

afterEach(() => {
  vi.useRealTimers()
})

describe('toastUndo', () => {
  it('commits once after the delay', async () => {
    const commit = vi.fn().mockResolvedValue(undefined)
    toastUndo({ message: '已标为垃圾', undoLabel: '撤销', commit, ms: 5000 })
    await vi.advanceTimersByTimeAsync(4999)
    expect(commit).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(1)
    expect(commit).toHaveBeenCalledTimes(1)
    await vi.advanceTimersByTimeAsync(10_000)
    expect(commit).toHaveBeenCalledTimes(1)
  })

  it('never commits when undone before the delay and runs onUndo', async () => {
    const commit = vi.fn()
    const onUndo = vi.fn()
    toastUndo({ message: '已标为垃圾', undoLabel: '撤销', commit, onUndo })
    shown[0]!.action!.onClick()
    await vi.advanceTimersByTimeAsync(20_000)
    expect(commit).not.toHaveBeenCalled()
    expect(onUndo).toHaveBeenCalledTimes(1)
  })

  it('commits pending work immediately when the page is hidden', async () => {
    const commit = vi.fn()
    toastUndo({ message: '已标为垃圾', undoLabel: '撤销', commit })
    window.dispatchEvent(new Event('pagehide'))
    expect(commit).toHaveBeenCalledTimes(1)
    await vi.advanceTimersByTimeAsync(20_000)
    expect(commit).toHaveBeenCalledTimes(1)
  })
})
