import type { MetaFieldsSchema } from '../meta-tools'
import type { CodeFunction } from './functions'

const line = (fn: CodeFunction, indent: string) =>
  `${indent}${fn.signature}${fn.note ? ` // ${fn.note}` : ''}`

/** The functions a script sees, as TypeScript: one namespace object per dotted prefix, plain functions for the rest. */
export function declareFunctions(
  functions: CodeFunction[],
  types: string[] = [],
): string {
  const spaces = new Map<string, CodeFunction[]>()
  const plain: CodeFunction[] = []
  for (const fn of functions) {
    const dot = fn.name.indexOf('.')
    if (dot === -1) plain.push(fn)
    else
      spaces.set(fn.name.slice(0, dot), [
        ...(spaces.get(fn.name.slice(0, dot)) ?? []),
        fn,
      ])
  }
  return [
    ...types,
    ...[...spaces].map(
      ([space, members]) =>
        `declare const ${space}: {\n${members.map((fn) => line(fn, '  ')).join('\n')}\n}`,
    ),
    ...plain.map((fn) => line(fn, 'declare function ')),
  ].join('\n')
}

/** describe(topic): longer notes the declarations leave out, read only when a script needs them. */
export function describeFunction(topics: Record<string, string>): CodeFunction {
  const names = Object.keys(topics)
  return {
    name: 'describe',
    signature: `describe(topic: ${names.map((name) => `'${name}'`).join(' | ')}): Promise<string>`,
    run: ([topic]) => {
      if (typeof topic !== 'string' || !(topic in topics))
        throw new Error(
          `No notes on ${String(topic)}. Topics: ${names.join(', ')}`,
        )
      return topics[topic]
    },
  }
}

export function metaTopic(schema: MetaFieldsSchema) {
  return [
    'Fields of the form beside the article. Change them only when the user asks or the edit calls for it (a slug or summary); leave tags and category alone otherwise.',
    ...Object.entries(schema).map(([key, field]) => {
      const example =
        field.example === undefined
          ? ''
          : ` e.g. ${JSON.stringify(field.example)}`
      return `- ${key}: ${field.description}${example}`
    }),
  ].join('\n')
}
