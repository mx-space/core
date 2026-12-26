import { describe, expect, it } from 'vitest'

import { createScriptProgressStore } from './script-progress-store'

describe('createScriptProgressStore', () => {
  it('collects a script under the tool call that started it', () => {
    const store = createScriptProgressStore()
    store.apply({ type: 'start', script: '1', toolCallId: 'c1', at: 100 })
    store.apply({
      type: 'call',
      script: '1',
      index: 0,
      name: 'doc.read',
      summary: 'a',
      at: 110,
    })
    store.apply({ type: 'log', script: '1', line: 'hi' })
    store.apply({ type: 'call-end', script: '1', index: 0, ok: true, at: 150 })
    store.apply({ type: 'end', script: '1', ok: true, at: 200 })

    expect(store.get('c1')).toEqual({
      script: '1',
      startedAt: 100,
      finishedAt: 200,
      ok: true,
      calls: [
        {
          name: 'doc.read',
          summary: 'a',
          startedAt: 110,
          finishedAt: 150,
          ok: true,
        },
      ],
      logs: ['hi'],
    })
  })

  it('ignores a script started outside a tool call', () => {
    const store = createScriptProgressStore()
    store.apply({ type: 'start', script: '1', at: 1 })
    store.apply({ type: 'log', script: '1', line: 'x' })
    expect(store.get('c1')).toBeUndefined()
  })

  it('follows a reused script id to the newest tool call', () => {
    const store = createScriptProgressStore()
    store.apply({ type: 'start', script: '1', toolCallId: 'old', at: 1 })
    store.apply({ type: 'start', script: '1', toolCallId: 'new', at: 2 })
    store.apply({ type: 'log', script: '1', line: 'x' })
    expect(store.get('old')?.logs).toEqual([])
    expect(store.get('new')?.logs).toEqual(['x'])
  })

  it('keeps the latest 200 log lines', () => {
    const store = createScriptProgressStore()
    store.apply({ type: 'start', script: '1', toolCallId: 'c', at: 1 })
    for (let i = 0; i < 250; i++)
      store.apply({ type: 'log', script: '1', line: String(i) })
    const logs = store.get('c')!.logs
    expect(logs).toHaveLength(200)
    expect(logs[0]).toBe('50')
  })

  it('notifies subscribers and gives a new snapshot on change', () => {
    const store = createScriptProgressStore()
    let calls = 0
    const stop = store.subscribe(() => calls++)
    store.apply({ type: 'start', script: '1', toolCallId: 'c', at: 1 })
    const first = store.get('c')
    store.apply({ type: 'log', script: '1', line: 'x' })
    expect(store.get('c')).not.toBe(first)
    stop()
    store.apply({ type: 'log', script: '1', line: 'y' })
    expect(calls).toBe(2)
  })
})
