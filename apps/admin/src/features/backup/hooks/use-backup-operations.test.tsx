import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act } from 'react'
import type { Root } from 'react-dom/client'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

import type { BackupFile } from '~/api/backups'
import { I18nProvider } from '~/i18n'

import { useBackupOperations } from './use-backup-operations'

const mocks = vi.hoisted(() => ({
  createBackup: vi.fn(),
  presentRestoreBackupKey: vi.fn(),
  presentRollbackConfirm: vi.fn(),
  rollbackBackup: vi.fn(),
  toast: Object.assign(vi.fn(), {
    dismiss: vi.fn(),
    error: vi.fn(),
    loading: vi.fn(() => 'rollback-toast'),
    success: vi.fn(),
    warning: vi.fn(),
  }),
}))

vi.mock('sonner', () => ({ toast: mocks.toast }))

vi.mock('~/api/backups', () => ({
  createBackup: mocks.createBackup,
  deleteBackup: vi.fn(),
  downloadBackup: vi.fn(),
  rollbackBackup: mocks.rollbackBackup,
  uploadAndRestoreBackup: vi.fn(),
}))

vi.mock('../components/RollbackConfirmDialog', () => ({
  presentRollbackConfirm: mocks.presentRollbackConfirm,
}))

vi.mock('../components/BackupKeyModals', () => ({
  presentBackupRestore: vi.fn(),
  presentRestoreBackupKey: mocks.presentRestoreBackupKey,
}))

type Operations = ReturnType<typeof useBackupOperations>

let root: Root
let current: Operations

function Probe() {
  current = useBackupOperations({ onCreated: vi.fn(), onRemoved: vi.fn() })
  return null
}

function deferred() {
  let resolve!: () => void
  const promise = new Promise<void>((done) => {
    resolve = done
  })
  return { promise, resolve }
}

const plain: BackupFile = { createdAt: '', filename: 'a.zip', size: '1 MB' }
const encrypted: BackupFile = { ...plain, encrypted: true }

beforeEach(async () => {
  vi.clearAllMocks()
  mocks.presentRollbackConfirm.mockResolvedValue({ backupFirst: true })
  const container = document.createElement('div')
  document.body.append(container)
  root = createRoot(container)
  await act(async () =>
    root.render(
      <QueryClientProvider client={new QueryClient()}>
        <I18nProvider>
          <Probe />
        </I18nProvider>
      </QueryClientProvider>,
    ),
  )
})

afterEach(() => {
  act(() => root.unmount())
  document.body.innerHTML = ''
})

it('ignores a second rollback while the first is in flight', async () => {
  const backup = deferred()
  mocks.createBackup.mockReturnValue(backup.promise)
  mocks.rollbackBackup.mockResolvedValue(undefined)

  let first!: Promise<void>
  await act(async () => {
    first = current.rollback(plain)
  })
  expect(current.rollingBack).toBe(true)
  await act(async () => {
    await current.rollback(plain)
  })
  await act(async () => {
    backup.resolve()
    await first
  })

  expect(mocks.presentRollbackConfirm).toHaveBeenCalledTimes(1)
  expect(mocks.createBackup).toHaveBeenCalledTimes(1)
  expect(mocks.rollbackBackup).toHaveBeenCalledTimes(1)
  expect(current.rollingBack).toBe(false)
})

it('shows progress from the safety backup to the rollback', async () => {
  const backup = deferred()
  mocks.createBackup.mockReturnValue(backup.promise)
  const rollback = deferred()
  mocks.rollbackBackup.mockReturnValue(rollback.promise)

  let pending!: Promise<void>
  await act(async () => {
    pending = current.rollback(plain)
  })
  expect(mocks.toast.loading).toHaveBeenLastCalledWith(
    '正在创建安全备份…',
    expect.anything(),
  )
  await act(async () => backup.resolve())
  expect(mocks.toast.loading).toHaveBeenLastCalledWith(
    '正在回滚…',
    expect.objectContaining({ id: 'rollback-toast' }),
  )
  await act(async () => {
    rollback.resolve()
    await pending
  })
  expect(mocks.toast.success).toHaveBeenCalledWith(
    '回滚完成，重新载入后生效',
    expect.objectContaining({ id: 'rollback-toast' }),
  )
})

it('takes the safety backup once across decryption key retries', async () => {
  mocks.createBackup.mockResolvedValue(new Blob())
  mocks.rollbackBackup.mockImplementation(
    async ({ decryptionKey }: { decryptionKey?: string }) => {
      if (decryptionKey === 'wrong-key') throw new Error('wrong key')
    },
  )
  let onRestore!: (key: string) => Promise<void>
  const keyModal = deferred()
  mocks.presentRestoreBackupKey.mockImplementation(
    (callback: (key: string) => Promise<void>) => {
      onRestore = callback
      return keyModal.promise
    },
  )

  let pending!: Promise<void>
  await act(async () => {
    pending = current.rollback(encrypted)
  })
  await act(async () => {
    await expect(onRestore('wrong-key')).rejects.toThrow()
  })
  await act(async () => {
    await onRestore('right-key')
    keyModal.resolve()
    await pending
  })

  expect(mocks.createBackup).toHaveBeenCalledTimes(1)
  expect(mocks.rollbackBackup).toHaveBeenCalledTimes(2)
  expect(mocks.rollbackBackup).toHaveBeenLastCalledWith({
    decryptionKey: 'right-key',
    filename: 'a.zip',
  })
})

it('still aborts when the safety backup fails', async () => {
  mocks.createBackup.mockRejectedValue(new Error('disk full'))

  await act(async () => {
    await current.rollback(plain)
  })

  expect(mocks.rollbackBackup).not.toHaveBeenCalled()
  expect(mocks.toast.error).toHaveBeenCalledWith(
    '先行备份失败，已中止回滚',
    expect.objectContaining({ id: 'rollback-toast' }),
  )
  expect(current.rollingBack).toBe(false)
})
