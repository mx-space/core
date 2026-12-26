// @vitest-environment node
import { describe, expect, it, vi } from 'vitest'

import {
  buildLoadSkillFunction,
  parseAgentSkills,
} from '../../agent-skills/agent-skills'
import { buildImageFunctions } from '../image-tools'
import { buildMetaFunctions } from '../meta-tools'

vi.mock('~/api/ai-image', () => ({
  generateImage: vi.fn(async () => ({ taskId: 't1' })),
  waitForImageTask: vi.fn(async () => ({
    url: 'https://cdn.test/generated.png',
  })),
}))

const context = { addImage: () => true }

describe('meta functions', () => {
  const fields: Record<string, unknown> = { title: 'Hi', slug: '' }
  const [read, write] = buildMetaFunctions({
    getFields: () => fields,
    schema: { title: { description: 'Title' }, slug: { description: 'Slug' } },
    setFields: (updates) => {
      Object.assign(fields, updates)
    },
  })

  it('reads all fields or the ones asked for', async () => {
    expect(await read.run([], context)).toEqual({ title: 'Hi', slug: '' })
    expect(await read.run([['slug']], context)).toEqual({ slug: '' })
  })

  it('writes known fields and refuses unknown ones', async () => {
    await write.run([{ slug: 'hello' }], context)
    expect(fields.slug).toBe('hello')
    await expect(write.run([{ pin: true }], context)).rejects.toThrow(
      /Unknown fields: pin/,
    )
  })
})

describe('load_skill', () => {
  const skill = buildLoadSkillFunction(
    parseAgentSkills({
      './chart/SKILL.md':
        '---\nname: chart\ndescription: Draw charts\n---\nUse one accent.\n',
      './chart/references/colors.md': 'Blue.',
    }),
  )

  it('declares the skill names', () => {
    expect(skill.signature).toContain("name: 'chart'")
  })

  it('returns the instructions with the files it has', async () => {
    expect(await skill.run(['chart'], context)).toBe(
      'Use one accent.\n\n---\nFiles (load_skill(name, file)): references/colors.md',
    )
  })

  it('returns one of its files', async () => {
    expect(await skill.run(['chart', 'references/colors.md'], context)).toBe(
      'Blue.',
    )
  })

  it('names the skills when one is unknown', async () => {
    expect(() => skill.run(['nope'], context)).toThrow(/Skills: chart/)
  })
})

describe('generate_image', () => {
  it('saves the image into the workspace and returns its path', async () => {
    const save = vi.fn(async () => '/embeds/cover.png')
    const [generate] = buildImageFunctions({ saveToWorkspace: save })
    expect(await generate.run(['a cat', { name: 'cover' }], context)).toBe(
      '/embeds/cover.png',
    )
    expect(save).toHaveBeenCalledWith('https://cdn.test/generated.png', 'cover')
  })

  it('returns the URL without a workspace', async () => {
    const [generate] = buildImageFunctions()
    expect(await generate.run(['a cat'], context)).toBe(
      'https://cdn.test/generated.png',
    )
  })
})
