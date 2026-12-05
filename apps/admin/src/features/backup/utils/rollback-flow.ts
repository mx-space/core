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
