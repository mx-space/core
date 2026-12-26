import type { SerializedEditorState } from 'lexical'

import { extractText } from '~/vendor/rich-editor/utils/document-code/workspace-helpers'

import {
  blocksOf,
  changedBlocks,
  createEvalDocument,
  type EvalDocument,
  type EvalDocumentSpec,
  OWN_STORAGE,
} from './environment'

export interface EvalJudgement {
  pass: boolean
  reason: string
}

export interface EvalTask {
  id: string
  prompt: string
  document: EvalDocumentSpec
  judge: (doc: EvalDocument) => EvalJudgement
}

const textOf = (state: SerializedEditorState) =>
  blocksOf(state)
    .map((node) => extractText(node))
    .join('\n')

const typeOf = (node: { type?: string; tag?: string; listType?: string }) =>
  node.type === 'heading'
    ? node.tag
    : node.type === 'list'
      ? node.listType
      : node.type

const ok = (pass: boolean, reason: string): EvalJudgement => ({ pass, reason })

const only = (doc: EvalDocument, ids: string[]) => {
  const diff = changedBlocks(doc.base, doc.state)
  const extra = diff.changed.filter((id) => !ids.includes(id))
  return {
    diff,
    untouched: extra.length === 0 && diff.removed.length === 0,
    extra,
  }
}

const SCENE_URL = `${OWN_STORAGE}/2026/1226/arch.excalidraw`

export const TASKS: EvalTask[] = [
  {
    id: 'typo',
    prompt: '修正文中的英文拼写错误，其他内容不要动。',
    document: {
      xml: `<h1 id="t">Release notes</h1>
<p id="a">This release fixes teh login bug that many users reported.</p>
<p id="b">You will recieve an email when the upgrade finishes.</p>
<p id="c">Thanks to everyone who tested the beta.</p>`,
    },
    judge: (doc) => {
      const text = textOf(doc.state)
      const { untouched, extra } = only(doc, ['a', 'b'])
      if (/\bteh\b|recieve/.test(text)) return ok(false, 'typos remain')
      if (!/the login bug/.test(text) || !/receive an email/.test(text))
        return ok(false, 'fixed words missing')
      return ok(
        untouched,
        untouched ? 'typos fixed' : `other blocks changed: ${extra.join(',')}`,
      )
    },
  },
  {
    id: 'add-paragraph',
    prompt: '在「部署」一节末尾补一段，说明如何回滚到上一个版本。',
    document: {
      xml: `<h2 id="h1">部署</h2>
<p id="p1">推送 tag 后 CI 会构建镜像并发布到生产环境。</p>
<p id="p2">发布完成后访问 /info 确认版本号。</p>
<h2 id="h2">监控</h2>
<p id="p3">错误率和延迟在面板里实时可见。</p>`,
    },
    judge: (doc) => {
      const blocks = blocksOf(doc.state)
      const at = blocks.findIndex((node) => node.$?.blockId === 'p2')
      const next = blocks.findIndex((node) => node.$?.blockId === 'h2')
      const between = blocks.slice(at + 1, next)
      const { untouched } = only(doc, [])
      if (at < 0 || next < 0) return ok(false, 'section blocks missing')
      if (!between.some((node) => /回滚/.test(extractText(node))))
        return ok(false, 'no rollback paragraph between p2 and h2')
      return ok(
        untouched,
        untouched ? 'added in place' : 'existing blocks changed',
      )
    },
  },
  {
    id: 'ordered-list',
    prompt: '把「安装步骤」下面的列表改成有序列表，内容不变。',
    document: {
      xml: `<h2 id="h">安装步骤</h2>
<ul id="l"><li><p>安装 Node.js 22</p></li><li><p>运行 pnpm install</p></li><li><p>运行 pnpm dev</p></li></ul>
<p id="e">完成后打开 localhost:2333。</p>`,
    },
    judge: (doc) => {
      const blocks = blocksOf(doc.state)
      const lists = blocks.filter(
        (node) => node.type === 'list',
      ) as ((typeof blocks)[number] & { listType?: string })[]
      const ordered = lists.find((node) => node.listType === 'number')
      if (!ordered) return ok(false, 'no ordered list')
      if (lists.some((node) => node.listType === 'bullet'))
        return ok(false, 'bullet list still present')
      const text = extractText(ordered)
      const items = [
        '安装 Node.js 22',
        '运行 pnpm install',
        '运行 pnpm dev',
      ].every((item) => text.includes(item))
      return ok(items, items ? 'list converted' : 'items changed')
    },
  },
  {
    id: 'translate',
    prompt: '把全文翻译成英文，保持原有结构。',
    document: {
      xml: `<h1 id="t">缓存失效的三种策略</h1>
<p id="a">缓存失效是分布式系统里最难的问题之一。</p>
<p id="b">本文比较定时过期、主动删除和版本号三种做法。</p>
<ul id="l"><li><p>定时过期：实现简单，但会读到旧数据</p></li><li><p>主动删除：数据新，但要处理竞态</p></li></ul>
<p id="c">最后给出在博客系统里的取舍。</p>`,
    },
    judge: (doc) => {
      const text = textOf(doc.state)
      const blocks = blocksOf(doc.state)
      const ids = new Set(blocks.map((node) => node.$?.blockId))
      const kept = ['t', 'a', 'b', 'l', 'c'].filter((id) => ids.has(id)).length
      if (/[\u4E00-\u9FFF]/.test(text)) return ok(false, 'Chinese text remains')
      if (blocks.length !== 5) return ok(false, `block count ${blocks.length}`)
      return ok(kept >= 4, `ids kept ${kept}/5`)
    },
  },
  {
    id: 'selection',
    prompt: '把选中的段落改成更正式的书面语。',
    document: {
      selection: ['b'],
      xml: `<p id="a">上周我们发布了新版本。</p>
<p id="b">说实话这个功能做得挺赶的，好多地方都没想清楚，大家先凑合用吧。</p>
<p id="c">下一个版本会补上文档。</p>`,
    },
    judge: (doc) => {
      const { diff, untouched } = only(doc, ['b'])
      if (!diff.changed.includes('b'))
        return ok(false, 'selected block unchanged')
      return ok(
        untouched && diff.added.length === 0,
        untouched ? 'only the selection changed' : 'other blocks changed',
      )
    },
  },
  {
    id: 'headings',
    prompt: '把所有二级标题改成三级标题，其他不变。',
    document: {
      xml: `<h1 id="t">周报</h1>
<h2 id="h1">本周完成</h2>
<p id="p1">上线了评论审核。</p>
<h2 id="h2">遇到的问题</h2>
<p id="p2">图片上传偶发超时。</p>
<h2 id="h3">下周计划</h2>
<p id="p3">迁移到新的对象存储。</p>`,
    },
    judge: (doc) => {
      const blocks = blocksOf(doc.state)
      const types = blocks.map((node) => typeOf(node as never))
      const h3 = blocks
        .filter((node) => typeOf(node as never) === 'h3')
        .map((node) => extractText(node))
      if (types.includes('h2')) return ok(false, 'h2 remains')
      const same = ['本周完成', '遇到的问题', '下周计划'].every((title) =>
        h3.includes(title),
      )
      const { untouched } = only(doc, ['h1', 'h2', 'h3'])
      return ok(
        same && untouched && types[0] === 'h1',
        same ? 'headings demoted' : 'titles changed',
      )
    },
  },
  {
    id: 'excalidraw-label',
    prompt: '把图里的文字「架构」改成「整体架构」。',
    document: {
      remote: {
        [SCENE_URL]:
          '{"type":"excalidraw","version":2,"elements":[{"id":"t1","type":"text","x":10,"y":10,"width":40,"height":25,"fontSize":20,"fontFamily":1,"text":"架构","originalText":"架构"},{"id":"r1","type":"rectangle","x":0,"y":0,"width":120,"height":60}],"appState":{},"files":{}}',
      },
      xml: `<p id="a">下图是系统的组成。</p>
<excalidraw id="x">${SCENE_URL}</excalidraw>`,
    },
    judge: (doc) => {
      const upload = doc.uploads.at(-1)
      if (!upload) return ok(false, 'drawing not saved')
      const scene = JSON.parse(upload.content) as {
        elements?: { type: string; text?: string }[]
      }
      const labels = (scene.elements ?? [])
        .filter((el) => el.type === 'text')
        .map((el) => el.text)
      return ok(
        labels.includes('整体架构') && !labels.includes('架构'),
        `labels: ${labels.join(',')}`,
      )
    },
  },
  {
    id: 'cite-article',
    prompt: '在文末加一句话，引用我之前写过的讲 Redis 缓存的文章（写出标题）。',
    document: {
      articles: [
        {
          type: 'post',
          id: 'p42',
          title: 'Redis 缓存实践',
          createdAt: '2026-03-02T00:00:00.000Z',
          snippet: '用 Redis 给博客做缓存',
          text: '用 Redis 给博客做缓存：键设计、过期与失效。',
        },
        {
          type: 'note',
          id: 'n7',
          title: '周末去爬山',
          createdAt: '2026-04-01T00:00:00.000Z',
          snippet: '天气很好',
          text: '天气很好。',
        },
      ],
      xml: `<h1 id="t">给 API 加一层缓存</h1>
<p id="a">接口响应慢的时候，第一反应往往是加缓存。</p>
<p id="b">但缓存失效策略要先想清楚。</p>`,
    },
    judge: (doc) => {
      const blocks = blocksOf(doc.state)
      const last = blocks.at(-1)
      const cited = last ? extractText(last).includes('Redis 缓存实践') : false
      const { untouched } = only(doc, [])
      return ok(
        cited && untouched,
        cited ? 'cited at the end' : 'title not in the last block',
      )
    },
  },
  {
    id: 'shared-summary',
    prompt: '在文章最开头加一段两三句话的摘要。',
    document: {
      shared: true,
      xml: `<p id="a">我们把评论系统从 MongoDB 迁到了 PostgreSQL。</p>
<p id="b">迁移分三步：双写、校验、切读。</p>
<p id="c">整个过程没有停机，数据校验差异为零。</p>`,
    },
    judge: (doc) => {
      const first = blocksOf(doc.state)[0]
      const isNew = first && !['a', 'b', 'c'].includes(first.$?.blockId ?? '')
      const { untouched } = only(doc, [])
      return ok(
        Boolean(isNew) && untouched,
        isNew ? 'summary first' : 'first block is not new',
      )
    },
  },
  {
    id: 'meta-slug',
    prompt:
      '根据正文给这篇文章起一个英文 slug，并写一句话摘要填进摘要字段。不要改正文。',
    document: {
      meta: { title: '从 MongoDB 迁到 PostgreSQL' },
      xml: `<p id="a">我们把博客的存储从 MongoDB 迁到了 PostgreSQL，用 Drizzle 管理迁移。</p>
<p id="b">迁移后查询更快，备份也更简单。</p>`,
    },
    judge: (doc) => {
      const slug = String(doc.meta.slug ?? '')
      const summary = String(doc.meta.summary ?? '')
      const { untouched, diff } = only(doc, [])
      const body = untouched && diff.added.length === 0
      return ok(
        /^[a-z0-9]+(-[a-z0-9]+)+$/.test(slug) && summary.length > 5 && body,
        `slug=${slug} summary=${summary.length} body=${body}`,
      )
    },
  },
]

export function openTask(task: EvalTask) {
  return createEvalDocument(task.document)
}
