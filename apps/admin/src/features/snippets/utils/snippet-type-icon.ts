import type { LucideIcon } from 'lucide-react'
import {
  Code,
  FileCode,
  FileJson,
  FileText,
  FunctionSquare,
} from 'lucide-react'

import { SnippetType } from '~/models/snippet'

const typeIconMap: Record<SnippetType, LucideIcon> = {
  [SnippetType.JSON]: FileJson,
  [SnippetType.JSON5]: Code,
  [SnippetType.Function]: FunctionSquare,
  [SnippetType.Skill]: FileText,
  [SnippetType.Text]: FileText,
  [SnippetType.YAML]: FileCode,
}

const typeIconColorMap: Record<SnippetType, string> = {
  [SnippetType.JSON]: 'text-orange-500',
  [SnippetType.JSON5]: 'text-purple-500',
  [SnippetType.Function]: 'text-blue-500',
  [SnippetType.Skill]: 'text-teal-500',
  [SnippetType.Text]: 'text-fg-subtle',
  [SnippetType.YAML]: 'text-red-500',
}

export function getSnippetTypeIcon(type: SnippetType) {
  return {
    color: typeIconColorMap[type] ?? 'text-fg-subtle',
    Icon: typeIconMap[type] ?? FileText,
  }
}
