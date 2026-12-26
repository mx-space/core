function readonlyEntries(paths: string[]) {
  const files = new Set(paths)
  const dirs = new Set<string>()
  for (const path of paths) {
    let dir = path.slice(0, path.lastIndexOf('/'))
    while (dir) {
      dirs.add(dir)
      dir = dir.slice(0, dir.lastIndexOf('/'))
    }
  }
  return { dirs, files }
}

/** The files a run works on (embeds, skill references), with read-only and locked paths and per-script tracking. */
export class WorkspaceFiles {
  private readonly files: Map<string, string>
  private readonly readonly: ReturnType<typeof readonlyEntries>
  private readonly locked: Set<string>
  touched = new Set<string>()
  written = new Set<string>()

  constructor(
    files: Record<string, string>,
    readonlyPaths: string[] = [],
    lockedPaths: string[] = [],
  ) {
    this.files = new Map(Object.entries(files))
    this.readonly = readonlyEntries(readonlyPaths)
    this.locked = new Set(lockedPaths)
  }

  /** Starts tracking for one script. */
  reset() {
    this.touched = new Set()
    this.written = new Set()
  }

  has(path: string) {
    return this.files.has(path)
  }

  list(prefix: string) {
    return [...this.files.keys()]
      .filter((path) => path.startsWith(prefix))
      .sort()
  }

  read(path: string): string {
    const text = this.files.get(path)
    if (text === undefined) throw new Error(`${path} does not exist.`)
    this.touched.add(path)
    return text
  }

  isWritable(path: string) {
    const { dirs, files } = this.readonly
    const parent = path.slice(0, path.lastIndexOf('/'))
    return !(
      files.has(path) ||
      dirs.has(path) ||
      dirs.has(parent) ||
      this.locked.has(path)
    )
  }

  write(path: string, text: string) {
    if (!this.isWritable(path)) throw new Error(`${path} is read-only.`)
    this.files.set(path, text)
    this.touched.add(path)
    this.written.add(path)
  }

  /** Writes on the workspace's own behalf (re-measured drawings, registered media), past the read-only rules. */
  put(path: string, text: string) {
    this.files.set(path, text)
  }

  lock(path: string) {
    this.locked.add(path)
  }

  /** Reads without marking, for projection. */
  peek(path: string) {
    return this.files.get(path) ?? null
  }
}
