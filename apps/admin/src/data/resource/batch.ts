export interface BatchResult {
  failedCount: number
  fulfilledKeys: string[]
  successCount: number
}

export async function settleEach(
  ids: string[],
  run: (id: string) => Promise<unknown>,
): Promise<BatchResult> {
  const results = await Promise.allSettled(ids.map((id) => run(id)))
  const fulfilledKeys = ids.filter(
    (_, index) => results[index].status === 'fulfilled',
  )
  return {
    failedCount: ids.length - fulfilledKeys.length,
    fulfilledKeys,
    successCount: fulfilledKeys.length,
  }
}
