export type AnalyzeTab = 'content' | 'visits'

export function parseAnalyzeTab(value: string | null): AnalyzeTab {
  return value === 'content' ? 'content' : 'visits'
}
