export type RollbackOutcome = 'backup-failed' | 'done' | 'rollback-failed'

export async function runRollback(input: {
  backupFirst: boolean
  createBackup: () => Promise<unknown>
  rollback: () => Promise<unknown>
}): Promise<RollbackOutcome> {
  if (input.backupFirst) {
    try {
      await input.createBackup()
    } catch {
      return 'backup-failed'
    }
  }
  try {
    await input.rollback()
  } catch {
    return 'rollback-failed'
  }
  return 'done'
}

export type RollbackStage = 'backup' | 'rollback'

export function createRollbackAttempt(input: {
  backupFirst: boolean
  createBackup: () => Promise<unknown>
  rollback: (decryptionKey?: string) => Promise<unknown>
  onStage: (stage: RollbackStage) => void
}) {
  let backedUp = false
  return (decryptionKey?: string) =>
    runRollback({
      backupFirst: input.backupFirst && !backedUp,
      createBackup: async () => {
        input.onStage('backup')
        await input.createBackup()
        backedUp = true
      },
      rollback: () => {
        input.onStage('rollback')
        return input.rollback(decryptionKey)
      },
    })
}
