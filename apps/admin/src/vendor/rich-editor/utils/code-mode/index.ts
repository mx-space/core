import type { AgentToolConfig } from '@haklex/rich-agent-core'

import type { AgentSkill } from '../../agent-skills/agent-skills'
import { buildLoadSkillFunction } from '../../agent-skills/agent-skills'
import type { EmbedMount } from '../document-code/embed-mount'
import { buildMetaFunctions, type MetaFieldsSchema } from '../meta-tools'
import { declareFunctions, describeFunction, metaTopic } from './declarations'
import {
  createDocumentWorkspace,
  type CreateDocumentWorkspaceOptions,
} from './document-workspace'
import { createEmbedFunctions } from './embed-functions'
import type { CodeFunction } from './functions'
import { DOC_TOPIC } from './prompt'
import { createReplTools, type ReplToolsOptions } from './repl-tools'

export { buildDocumentCodeSystemMessages } from './prompt'
export { POLL_TOOL, REPL_TOOL } from './repl-tools'
export type { ScriptProgressEvent } from './script-progress'

const PREAMBLE = [
  'Runs JavaScript as an async function body: return a value; console.log output is returned too.',
  'All functions are async. Do the whole job in one script when you can; nothing carries over between calls.',
  '"Script running with id N" means: call poll with N.',
].join(' ')

export interface CodeModeOptions {
  workspace: CreateDocumentWorkspaceOptions & { embeds?: EmbedMount }
  skills: AgentSkill[]
  meta?: Parameters<typeof buildMetaFunctions>[0] & { schema: MetaFieldsSchema }
  /** Builds the image functions with the workspace's saver; kept out of this module so it loads without the browser API client. */
  image?: (
    saveToWorkspace: (url: string, name: string) => Promise<string>,
  ) => CodeFunction[]
  host: ReplToolsOptions['host']
  forward?: ReplToolsOptions['forward']
  onProgress?: ReplToolsOptions['onProgress']
  currentCallId?: ReplToolsOptions['currentCallId']
}

/** The write agent in code mode: the document workspace, its functions, and the repl and poll tools that run them. */
export function createCodeModeAgent(options: CodeModeOptions) {
  const workspace = createDocumentWorkspace(options.workspace)
  const topics: Record<string, string> = { doc: DOC_TOPIC }
  const types: string[] = []
  const functions: CodeFunction[] = [
    ...workspace.functions,
    ...createEmbedFunctions({
      session: workspace.ensureSession,
      embeds: options.workspace.embeds,
    }),
    buildLoadSkillFunction(options.skills),
  ]
  if (options.meta) {
    functions.push(...buildMetaFunctions(options.meta))
    topics.meta = metaTopic(options.meta.schema)
  }
  if (options.image) functions.push(...options.image(workspace.addEmbedFile))
  functions.push(describeFunction(topics))
  const description = `${PREAMBLE}\n\n${declareFunctions(functions, types)}`
  const repl = createReplTools({
    functions,
    host: options.host,
    description,
    forward: options.forward,
    finish: workspace.finish,
    onProgress: options.onProgress,
    currentCallId: options.currentCallId,
  })
  const tools: AgentToolConfig[] = [repl.repl, repl.poll]
  return {
    tools,
    functions,
    workspace,
    beginRun: () => {
      workspace.beginRun()
      repl.beginRun()
    },
    endRun: repl.endRun,
    dispose: repl.dispose,
  }
}
