import type { CodeFunction } from './code-mode/functions'

export interface MetaFieldDescriptor {
  description: string
  enum?: readonly string[]
  example?: unknown
  type?: 'boolean' | 'number' | 'object' | 'string' | 'string[]'
}

export type MetaFieldsSchema = Record<string, MetaFieldDescriptor>

interface BuildMetaToolsOptions {
  getFields: () => Record<string, unknown>
  schema: MetaFieldsSchema
  setFields: (updates: Record<string, unknown>) => Promise<void> | void
}

/** meta.read / meta.write for code mode: validated against the form's schema, returning plain values. */
export function buildMetaFunctions({
  getFields,
  schema,
  setFields,
}: BuildMetaToolsOptions): CodeFunction[] {
  const allowed = Object.keys(schema)
  return [
    {
      name: 'meta.read',
      signature: 'read(keys?: string[]): Promise<Record<string, unknown>>',
      run: ([keys]) => {
        const all = getFields()
        const requested =
          Array.isArray(keys) && keys.length
            ? (keys as string[])
            : Object.keys(all)
        const unknown = requested.filter((key) => !(key in all))
        if (unknown.length)
          throw new Error(
            `Unknown fields: ${unknown.join(', ')}. Fields: ${allowed.join(', ')}`,
          )
        return Object.fromEntries(requested.map((key) => [key, all[key]]))
      },
    },
    {
      name: 'meta.write',
      signature: 'write(fields: Record<string, unknown>)',
      note: "describe('meta') lists fields",
      run: async ([fields]) => {
        if (!fields || typeof fields !== 'object' || Array.isArray(fields))
          throw new Error('fields must be an object.')
        const ignored = Object.keys(fields).filter((key) => !(key in schema))
        if (ignored.length)
          throw new Error(
            `Unknown fields: ${ignored.join(', ')}. Fields: ${allowed.join(', ')}`,
          )
        await setFields(fields as Record<string, unknown>)
      },
    },
  ]
}
