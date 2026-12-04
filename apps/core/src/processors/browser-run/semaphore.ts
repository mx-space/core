export class Semaphore {
  private active = 0
  private readonly waiters: Array<() => void> = []

  constructor(private readonly limit: number) {}

  async acquire(signal: AbortSignal): Promise<() => void> {
    if (signal.aborted) throw signal.reason
    if (this.active < this.limit) {
      this.active += 1
      return this.createRelease()
    }
    await new Promise<void>((resolve, reject) => {
      const grant = () => {
        signal.removeEventListener('abort', onAbort)
        resolve()
      }
      const onAbort = () => {
        const index = this.waiters.indexOf(grant)
        if (index !== -1) this.waiters.splice(index, 1)
        reject(signal.reason)
      }
      this.waiters.push(grant)
      signal.addEventListener('abort', onAbort, { once: true })
    })
    return this.createRelease()
  }

  private createRelease(): () => void {
    let released = false
    return () => {
      if (released) return
      released = true
      const next = this.waiters.shift()
      if (next) next()
      else this.active -= 1
    }
  }
}
