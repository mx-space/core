import { describe, expect, it, vi } from 'vitest'

import { createRollbackAttempt, runRollback } from './rollback-flow'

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

describe('createRollbackAttempt', () => {
  it('takes the safety backup once across retries', async () => {
    const createBackup = vi.fn(async () => undefined)
    const rollback = vi.fn(async (key?: string) => {
      if (key === 'wrong') throw new Error('bad key')
    })
    const stages: string[] = []
    const attempt = createRollbackAttempt({
      backupFirst: true,
      createBackup,
      onStage: (stage) => stages.push(stage),
      rollback,
    })
    expect(await attempt('wrong')).toBe('rollback-failed')
    expect(await attempt('right')).toBe('done')
    expect(createBackup).toHaveBeenCalledTimes(1)
    expect(stages).toEqual(['backup', 'rollback', 'rollback'])
  })

  it('retries the safety backup after it failed and never rolls back', async () => {
    const createBackup = vi.fn(async () => {
      throw new Error('disk full')
    })
    const rollback = vi.fn()
    const attempt = createRollbackAttempt({
      backupFirst: true,
      createBackup,
      onStage: () => {},
      rollback,
    })
    expect(await attempt()).toBe('backup-failed')
    expect(await attempt()).toBe('backup-failed')
    expect(rollback).not.toHaveBeenCalled()
  })
})
