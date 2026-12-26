import type { ChatBubble } from '@haklex/rich-agent-core'

export function getAgentBubbleKey(bubble: ChatBubble, index: number) {
  if (bubble.type === 'diff_review') return `diff:${bubble.batchId}`
  if (bubble.type === 'tool_call_group') return `tool-group:${bubble.id}`
  if (bubble.type === 'thinking' && bubble.id) return `thinking:${bubble.id}`
  return `${bubble.type}:${index}`
}
