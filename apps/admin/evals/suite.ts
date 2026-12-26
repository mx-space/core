import { mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'

import type { EvalArm } from './arms'
import {
  fixedTextChars,
  type EvalModel,
  type EvalTurnResult,
  runTurn,
} from './harness'
import { type EvalJudgement, type EvalTask, openTask } from './tasks'

export interface EvalTaskResult {
  task: string
  pass: boolean
  reason: string
  status: EvalTurnResult['status']
  error?: string
  usage: EvalTurnResult['usage']
  toolCalls: number
  calls: EvalTurnResult['calls']
  reply: string
  ms: number
}

export interface EvalSuiteResult {
  date: string
  arm: string
  model: string
  fixedText: ReturnType<typeof fixedTextChars>
  results: EvalTaskResult[]
  totals: {
    passed: number
    tasks: number
    modelCalls: number
    promptTokens: number
    cacheRead: number
    output: number
    cacheReadShare: number
  }
}

export async function runSuite(options: {
  arm: EvalArm
  model: EvalModel
  tasks: EvalTask[]
}): Promise<EvalSuiteResult> {
  const results: EvalTaskResult[] = []
  let fixedText = { system: 0, tools: 0, total: 0 }
  for (const task of options.tasks) {
    const doc = openTask(task)
    const workspace = options.arm.create(doc)
    if (task === options.tasks[0]) fixedText = fixedTextChars(workspace)
    const started = Date.now()
    const turn = await runTurn({
      model: options.model,
      workspace,
      user: task.prompt,
      sessionId: `eval:${task.id}:${options.arm.name}`,
    })
    let judgement: EvalJudgement
    try {
      judgement =
        turn.status === 'complete'
          ? task.judge(doc)
          : { pass: false, reason: turn.error ?? 'failed' }
    } catch (error) {
      judgement = {
        pass: false,
        reason: `judge threw: ${(error as Error).message}`,
      }
    }
    results.push({
      task: task.id,
      ...judgement,
      status: turn.status,
      error: turn.error,
      usage: turn.usage,
      toolCalls: turn.calls.length,
      calls: turn.calls,
      reply: turn.reply,
      ms: Date.now() - started,
    })
  }
  const sum = (pick: (result: EvalTaskResult) => number) =>
    results.reduce((total, result) => total + pick(result), 0)
  const promptTokens = sum(
    (r) => r.usage.input + r.usage.cacheRead + r.usage.cacheWrite,
  )
  const cacheRead = sum((r) => r.usage.cacheRead)
  return {
    date: new Date().toISOString(),
    arm: options.arm.name,
    model: options.model.name,
    fixedText,
    results,
    totals: {
      passed: results.filter((r) => r.pass).length,
      tasks: results.length,
      modelCalls: sum((r) => r.usage.calls),
      promptTokens,
      cacheRead,
      output: sum((r) => r.usage.output),
      cacheReadShare: promptTokens ? cacheRead / promptTokens : 0,
    },
  }
}

export function summaryMarkdown(suite: EvalSuiteResult, command: string) {
  const rows = suite.results.map(
    (r) =>
      `| ${r.task} | ${r.pass ? 'pass' : 'FAIL'} | ${r.usage.calls} | ${r.toolCalls} | ${r.usage.input + r.usage.cacheRead + r.usage.cacheWrite} | ${r.usage.cacheRead} | ${r.usage.output} | ${r.reason.replaceAll('|', '/')} |`,
  )
  const t = suite.totals
  return [
    `# Write agent eval: ${suite.arm}`,
    '',
    `- Date: ${suite.date}`,
    `- Model: ${suite.model}`,
    `- Command: \`${command}\``,
    `- Fixed text: ${suite.fixedText.total} chars (system ${suite.fixedText.system}, tools ${suite.fixedText.tools})`,
    `- Passed: ${t.passed}/${t.tasks}; model calls ${t.modelCalls}; prompt tokens ${t.promptTokens} (cache read ${t.cacheRead}, ${(t.cacheReadShare * 100).toFixed(1)}%); output ${t.output}`,
    '',
    '| task | result | model calls | tool calls | prompt tokens | cache read | output | note |',
    '| --- | --- | --- | --- | --- | --- | --- | --- |',
    ...rows,
    '',
  ].join('\n')
}

export async function writeSuite(
  dir: string,
  suite: EvalSuiteResult,
  command: string,
) {
  await mkdir(dir, { recursive: true })
  await writeFile(join(dir, 'raw.json'), `${JSON.stringify(suite, null, 2)}\n`)
  await writeFile(join(dir, 'summary.md'), summaryMarkdown(suite, command))
}
