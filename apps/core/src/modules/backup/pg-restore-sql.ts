import { createReadStream, createWriteStream } from 'node:fs'
import { rename } from 'node:fs/promises'
import { once } from 'node:events'
import { finished } from 'node:stream/promises'

const SET_STATEMENT = /^SET\s+([\w.]+)\s*=/i
const COPY_FROM_STDIN = /^COPY\s.+\sFROM\s+stdin;$/i

function unsupportedSettingName(
  line: string,
  supported: ReadonlySet<string>,
): string | undefined {
  const name = SET_STATEMENT.exec(line)?.[1]?.toLowerCase()
  if (!name || name.includes('.') || supported.has(name)) return
  return name
}

export async function stripUnsupportedSettings(
  sqlPath: string,
  supported: ReadonlySet<string>,
): Promise<string[]> {
  const tmpPath = `${sqlPath}.filtered`
  const output = createWriteStream(tmpPath)
  const removed: string[] = []
  let inCopy = false
  let pending = ''

  const emit = async (line: string, newline: boolean) => {
    if (inCopy) {
      if (line === '\\.') inCopy = false
    } else if (COPY_FROM_STDIN.test(line)) {
      inCopy = true
    } else {
      const name = unsupportedSettingName(line, supported)
      if (name) {
        removed.push(name)
        return
      }
    }
    if (!output.write(newline ? `${line}\n` : line)) {
      await once(output, 'drain')
    }
  }

  try {
    for await (const chunk of createReadStream(sqlPath, { encoding: 'utf8' })) {
      const lines = (pending + chunk).split('\n')
      pending = lines.pop() ?? ''
      for (const line of lines) await emit(line, true)
    }
    if (pending) await emit(pending, false)
  } finally {
    output.end()
    await finished(output)
  }

  await rename(tmpPath, sqlPath)
  return removed
}
