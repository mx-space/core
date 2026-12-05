import { describe, expect, it, vi } from 'vitest'

import { runRollback } from './rollback-flow'

describe('runRollback', () => {
  it('backs up first, then rolls back', async () => {
    const calls: string[] = []
    const result = await runRollback({
      backupFirst: true,
      createBackup: vi.fn(async () => {
        calls.push('backup')
      }),
      rollback: vi.fn(async () => {
        calls.push('rollback')
      }),
    })
    expect(result).toBe('done')
    expect(calls).toEqual(['backup', 'rollback'])
  })

  it('never rolls back when the safety backup fails', async () => {
    const rollback = vi.fn()
    const result = await runRollback({
      backupFirst: true,
      createBackup: vi.fn(async () => {
        throw new Error('disk full')
      }),
      rollback,
    })
    expect(result).toBe('backup-failed')
    expect(rollback).not.toHaveBeenCalled()
  })

  it('skips the safety backup when it is turned off', async () => {
    const createBackup = vi.fn()
    const rollback = vi.fn(async () => undefined)
    const result = await runRollback({
      backupFirst: false,
      createBackup,
      rollback,
    })
    expect(result).toBe('done')
    expect(createBackup).not.toHaveBeenCalled()
    expect(rollback).toHaveBeenCalledTimes(1)
  })

  it('reports a failed rollback', async () => {
    const result = await runRollback({
      backupFirst: false,
      createBackup: vi.fn(),
      rollback: vi.fn(async () => {
        throw new Error('bad archive')
      }),
    })
    expect(result).toBe('rollback-failed')
  })
})
