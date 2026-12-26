import {
  buildDocumentCodeSystemMessages,
  createCodeModeAgent,
} from '~/vendor/rich-editor/utils/code-mode'
import { createQuickJsRunner } from '~/vendor/rich-editor/utils/code-mode/sandbox/quickjs-runner'
import { bundledAgentSkills } from '~/vendor/rich-editor/agent-skills/bundled'

import { withServerFunctions } from '../../core/src/modules/ai/ai-agent/ai-agent-code-mode'

import type { EvalDocument } from './environment'
import type { EvalWorkspace } from './harness'

export interface EvalArm {
  name: string
  create: (doc: EvalDocument) => EvalWorkspace
}

// The model sees repl and poll; server tools are server.* functions declared on repl, as core does.
export const codeArm: EvalArm = {
  name: 'code',
  create: (doc) => {
    const agent = createCodeModeAgent({
      workspace: {
        applyDocument: (target) => doc.apply(target),
        ownsWrites: () => true,
        getBaseState: () => doc.state,
        getEditorState: () => doc.state,
        getSelectionXml: () => doc.selectionXml,
        getReviewXml: () => '',
        embeds: doc.embeds,
      },
      skills: bundledAgentSkills,
      meta: {
        getFields: () => doc.meta,
        schema: doc.metaSchema,
        setFields: (updates) => {
          Object.assign(doc.meta, updates)
        },
      },
      host: createQuickJsRunner(),
      forward: async (name, args) => {
        const tool = doc.serverTools.find((item) => item.name === name)
        if (!tool) throw new Error(`${name} is not available.`)
        const outcome = await tool.execute(args[0] ?? {}, {})
        if (outcome.isError) throw new Error(outcome.content)
        return outcome.content
      },
    })
    const schemas = withServerFunctions(
      agent.tools.map(({ name, description, parameters }) => ({
        name,
        description,
        parameters,
      })),
      doc.serverTools,
    )
    return {
      tools: agent.tools.map((tool) => ({
        ...tool,
        description: schemas.find((schema) => schema.name === tool.name)!
          .description,
      })),
      system: buildDocumentCodeSystemMessages({ shared: doc.shared }).map(
        (message) => ('content' in message ? message.content : ''),
      ),
      beginRun: agent.beginRun,
      snapshotFiles: agent.workspace.snapshotFiles,
      touchedFiles: (name) =>
        name === 'repl' ? agent.workspace.touchedFiles() : [],
    }
  },
}

// The bash arm was the baseline; its runs stay in results/ (2026-12-26-r1-bash, r2-bash).
export const ARMS: Record<string, EvalArm> = { code: codeArm }
