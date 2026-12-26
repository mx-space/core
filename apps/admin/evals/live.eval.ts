import { resolve } from 'node:path'

import { describe, expect, it } from 'vitest'

import { ARMS } from './arms'
import { liveModel } from './live-model'
import { runSuite, writeSuite } from './suite'
import { TASKS } from './tasks'

// Live run: EVAL_API_KEY=… pnpm -C apps/admin eval
const arm = ARMS[process.env.EVAL_ARM ?? 'code']
const only = process.env.EVAL_TASKS?.split(',')
const hasKey = Boolean(process.env.EVAL_API_KEY ?? process.env.DEEPSEEK_API_KEY)

describe.runIf(hasKey)('write agent live eval', () => {
  it(`runs the ${arm?.name} arm`, async () => {
    expect(arm, `unknown EVAL_ARM ${process.env.EVAL_ARM}`).toBeDefined()
    const tasks = only ? TASKS.filter((task) => only.includes(task.id)) : TASKS
    const suite = await runSuite({ arm, model: liveModel(), tasks })
    const date = new Date().toISOString().slice(0, 10)
    const name = process.env.EVAL_NAME ?? 'write-agent'
    const dir = resolve(
      import.meta.dirname,
      'results',
      `${date}-${name}-${arm.name}`,
    )
    await writeSuite(dir, suite, `EVAL_ARM=${arm.name} pnpm -C apps/admin eval`)
    console.info(
      `${arm.name}: ${suite.totals.passed}/${suite.totals.tasks}, prompt tokens ${suite.totals.promptTokens} → ${dir}`,
    )
  })
})
