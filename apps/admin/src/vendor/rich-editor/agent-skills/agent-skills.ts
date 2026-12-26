import { load } from 'js-yaml'
import { z } from 'zod'

import type { CodeFunction } from '../utils/code-mode/functions'

export const SKILLS_ROOT = '/skills'
export const LOAD_SKILL_TOOL = 'load_skill'

export type AgentSkill = {
  name: string
  description: string
  body: string
  files: Record<string, string>
}

const FRONTMATTER = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?/

const frontmatterSchema = z.object({
  name: z.string().trim().min(1),
  description: z.string().trim().min(1),
})

function parseSkillEntry(dir: string, raw: string) {
  const match = FRONTMATTER.exec(raw)
  const parsed = frontmatterSchema.safeParse(match ? load(match[1]) : null)
  if (!parsed.success)
    throw new Error(
      `Agent skill ${dir}/SKILL.md needs frontmatter with name and description: ${parsed.error.message}`,
    )
  if (parsed.data.name !== dir)
    throw new Error(
      `Agent skill folder ${dir} must match its SKILL.md name ${parsed.data.name}`,
    )
  return {
    ...parsed.data,
    body: raw.slice(match![0].length).replace(/^\s*\n/, ''),
  }
}

export function parseAgentSkills(
  modules: Record<string, string>,
): AgentSkill[] {
  const byDir = new Map<string, Record<string, string>>()
  for (const [key, content] of Object.entries(modules)) {
    const [dir, ...rest] = key.replace(/^\.\//, '').split('/')
    if (!dir || rest.length === 0) continue
    const files = byDir.get(dir) ?? {}
    files[rest.join('/')] = content
    byDir.set(dir, files)
  }

  return [...byDir]
    .filter(([, files]) => 'SKILL.md' in files)
    .map(([dir, files]) => ({
      ...parseSkillEntry(dir, files['SKILL.md']),
      files: Object.fromEntries(
        Object.entries(files).map(([path, content]) => [
          `${SKILLS_ROOT}/${dir}/${path}`,
          content,
        ]),
      ),
    }))
    .sort((a, b) => a.name.localeCompare(b.name))
}

/** load_skill for code mode: the skill's instructions, or one of its files. */
export function buildLoadSkillFunction(skills: AgentSkill[]): CodeFunction {
  const byName = new Map(skills.map((skill) => [skill.name, skill]))
  return {
    name: LOAD_SKILL_TOOL,
    signature: `load_skill(name: ${skills.map((skill) => `'${skill.name}'`).join(' | ') || 'string'}, file?: string): Promise<string>`,
    note: 'follow it before work it covers',
    run: ([name, file]) => {
      const skill = typeof name === 'string' ? byName.get(name) : undefined
      if (!skill)
        throw new Error(
          `No skill named ${String(name)}. Skills: ${[...byName.keys()].join(', ')}`,
        )
      const references = Object.keys(skill.files).filter(
        (path) => !path.endsWith('/SKILL.md'),
      )
      if (file !== undefined) {
        const path = `${SKILLS_ROOT}/${skill.name}/${String(file).replace(/^\/+/, '')}`
        const content = skill.files[path]
        if (content === undefined)
          throw new Error(
            `${skill.name} has no file ${String(file)}. Files: ${references.map((ref) => ref.slice(SKILLS_ROOT.length + skill.name.length + 2)).join(', ')}`,
          )
        return content
      }
      const footer = references.length
        ? `\n\n---\nFiles (load_skill(name, file)): ${references.map((ref) => ref.slice(SKILLS_ROOT.length + skill.name.length + 2)).join(', ')}`
        : ''
      return `${skill.body.trimEnd()}${footer}`
    },
  }
}
