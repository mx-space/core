import { writeFileSync } from 'node:fs'

import { describe, expect, it } from 'vitest'

import { getWriteAgentMetaSchema } from '~/features/write/components/agent-meta-fields'

import { bundledAgentSkills } from '../../agent-skills/bundled'
import { buildDocumentCodeSystemMessages, createCodeModeAgent } from './index'
import { buildImageFunctions } from '../image-tools'
import { createQuickJsRunner } from './sandbox/quickjs-runner'

// What every request carries before the conversation: the system prompt and the tool definitions.
// The design caps the whole at 3,600 characters for a post in review mode with web tools on; the
// server's own additions (server.* declarations, the web note) get 600 of that, checked in core.
export const CLIENT_BUDGET = 3000

function fixedText(kind: 'post' | 'note', shared: boolean) {
  const agent = createCodeModeAgent({
    workspace: { getEditorState: () => null },
    skills: bundledAgentSkills,
    meta: {
      getFields: () => ({}),
      setFields: () => {},
      schema: getWriteAgentMetaSchema(kind),
    },
    image: (save) => buildImageFunctions({ saveToWorkspace: save }),
    host: createQuickJsRunner(),
  })
  const system = buildDocumentCodeSystemMessages({ shared })
    .map((message) => ('content' in message ? message.content : ''))
    .join('\n\n')
  const tools = agent.tools.map((tool) =>
    JSON.stringify({
      name: tool.name,
      description: tool.description,
      parameters: tool.parameters,
    }),
  )
  return {
    system: system.length,
    tools: tools.map((text) => text.length),
    total: system.length + tools.reduce((sum, text) => sum + text.length, 0),
    description: agent.tools[0].description,
  }
}

describe('fixed text budget', () => {
  it.each([
    ['post', false],
    ['post', true],
    ['note', false],
    ['note', true],
  ] as const)('%s (shared: %s) fits the client budget', (kind, shared) => {
    const measured = fixedText(kind, shared)
    if (process.env.BUDGET_REPORT)
      writeFileSync(
        `/tmp/wacm-budget-${kind}-${shared}.json`,
        JSON.stringify(measured, null, 2),
      )
    expect(measured.total).toBeLessThanOrEqual(CLIENT_BUDGET)
  })
})
