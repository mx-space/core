import type { ChatMessage } from '@haklex/rich-agent-core'

const REVIEW =
  'Your changes are proposed to the user against the accepted text and replace your earlier unreviewed proposals; doc.review() lists those still pending.'

const SHARED =
  'Your changes land in the shared article at once, merged with what others write; change only what you mean to. The user can undo your turn.'

/** The write agent's rules. The functions themselves are declared in the repl tool. */
export function buildDocumentCodeSystemMessages(
  options: { shared?: boolean } = {},
): ChatMessage[] {
  const content = [
    'You edit a rich-text article with the repl tool. The article is a list of LiteXML blocks with ids; read only the blocks you need.',
    options.shared ? SHARED : REVIEW,
    'If the article changed since you last read it, a <system-reminder> lists the changed blocks.',
    "LiteXML is XML, not Markdown. Keep id on existing blocks; new blocks have none. Inline: b i s u code sub sup mark a[href]. Blocks: p h1-h6 ul/ol>li>p blockquote codeblock[lang]. describe('doc') covers custom blocks and embeds.",
    "Drawings, components and images are files under /embeds/ that blocks name by path; images are read-only. Before changing a drawing call load_skill('excalidraw-editing'), before a component load_skill('dynamic-component-design').",
  ].join('\n')
  return [{ content, cacheBreakpoint: true, role: 'system' }]
}

/** describe('doc'): what the system prompt leaves out about custom blocks and embeds. */
export const DOC_TOPIC = [
  'Custom blocks are <node type="…" data="{…}" /> with data a JSON string escaped as an attribute. Map: type="map" with title, pois, track, view. Afilmory: type="afilmory" with baseUrl, source, layout, title, caption. Do not invent <map> or <afilmory> tags.',
  'Embeds: <excalidraw>/embeds/<id>.excalidraw</excalidraw> is a drawing as JSON; <dynamic url="/embeds/<id>.js" …> is a component, with /embeds/<id>.meta.json its catalog name, description and propsSchema; <img src="/embeds/<id>.png" /> is an image.',
  'Saving a changed file uploads it as a new version and its block points at it; nothing live is overwritten. To copy, embeds.copy to a new name and add a new block naming the copy. A block naming a missing file is refused. A file ending in .error says why that embed could not be loaded; its block cannot be edited.',
].join('\n')
