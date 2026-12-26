import { describe, expect, it } from 'vitest'

import { bundledAgentSkills } from '../../agent-skills/bundled'
import { declareFunctions, describeFunction, metaTopic } from './declarations'
import { createCodeModeAgent } from './index'
import { buildImageFunctions } from '../image-tools'
import { createQuickJsRunner } from './sandbox/quickjs-runner'

const context = { addImage: () => true }

describe('declarations', () => {
  it('groups dotted names into namespace objects and declares the rest as functions', () => {
    const text = declareFunctions([
      {
        name: 'doc.read',
        signature: 'read(): Promise<string>',
        note: 'LiteXML',
        run: () => '',
      },
      {
        name: 'load_skill',
        signature: 'load_skill(name: string): Promise<string>',
        run: () => '',
      },
    ])
    expect(text).toBe(
      'declare const doc: {\n  read(): Promise<string> // LiteXML\n}\ndeclare function load_skill(name: string): Promise<string>',
    )
  })

  it('declares every function the repl can call', () => {
    const agent = createCodeModeAgent({
      workspace: { getEditorState: () => null },
      skills: bundledAgentSkills,
      meta: {
        getFields: () => ({}),
        setFields: () => {},
        schema: { slug: { description: 'Slug' } },
      },
      image: (save) => buildImageFunctions({ saveToWorkspace: save }),
      host: createQuickJsRunner(),
    })
    const description = agent.tools[0].description
    for (const fn of agent.functions) {
      const method = fn.name.includes('.') ? fn.name.split('.')[1] : fn.name
      expect(description, fn.name).toContain(`${method}(`)
      expect(description).toContain(fn.signature)
    }
  })

  it('answers describe with the notes of a topic and names the topics otherwise', () => {
    const describeFn = describeFunction({
      meta: metaTopic({
        slug: { description: 'URL slug', example: 'my-post' },
      }),
    })
    expect(describeFn.run(['meta'], context)).toContain(
      '- slug: URL slug e.g. "my-post"',
    )
    expect(() => describeFn.run(['nope'], context)).toThrow(/Topics: meta/)
  })
})
