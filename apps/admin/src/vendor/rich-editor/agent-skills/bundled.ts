import { parseAgentSkills } from './agent-skills'

export const bundledAgentSkills = parseAgentSkills(
  import.meta.glob<string>('./**/*.md', {
    eager: true,
    import: 'default',
    query: '?raw',
  }),
)
