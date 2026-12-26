import { describe, expect, it } from 'vitest'

import { reconcileFiles, recordFiles } from '~/modules/ai/ai-agent/ai-agent-vfs'

const DOC = '<doc>\n<p id="a">one</p>\n<p id="b">two</p>\n</doc>'

describe('reconcileFiles', () => {
  it('ignores a file the agent has never read', () => {
    const result = reconcileFiles({}, [{ path: '/doc.xml', content: DOC }])

    expect(result.reminder).toBeNull()
    expect(result.known).toEqual({})
    expect(result.paths).toEqual([])
  })

  it('attaches an attachable file in full the first time and records it', () => {
    const result = reconcileFiles({}, [
      { path: '/selection.xml', content: '<p id="b">two</p>', attach: true },
    ])

    expect(result.reminder).toContain('/selection.xml')
    expect(result.reminder).toContain('<p id="b">two</p>')
    expect(result.known['/selection.xml']).toBe('<p id="b">two</p>')
    expect(result.paths).toEqual(['/selection.xml'])
  })

  it('tells the model a user attachment lives only in the message', () => {
    const result = reconcileFiles({}, [
      { path: '/attachments/glossary.md', content: '# terms', attach: true },
    ])

    expect(result.reminder).toContain(
      '/attachments/glossary.md (attached by the user, not a workspace file; full content below):\n# terms',
    )
  })

  it('skips an empty attachable file the agent has never seen', () => {
    const result = reconcileFiles({}, [
      { path: '/selection.xml', content: '', attach: true },
    ])

    expect(result.reminder).toBeNull()
  })

  it('lists the article blocks someone else changed, as they are now', () => {
    const next = DOC.replace('two', 'TWO')
    const result = reconcileFiles({ '/doc.xml': DOC }, [
      { path: '/doc.xml', content: next },
    ])

    expect(result.reminder).toMatch(/^<system-reminder>/)
    expect(result.reminder).toContain(
      '- changed b, was:\n<p id="b">two</p>\nnow:\n<p id="b">TWO</p>',
    )
    expect(result.reminder).not.toContain('<p id="a">')
    expect(result.known['/doc.xml']).toBe(next)
    expect(result.paths).toEqual(['/doc.xml'])
  })

  it('names blocks added and removed in the article', () => {
    const next = DOC.replace('<p id="b">two</p>', '<p id="n">new</p>')
    const result = reconcileFiles({ '/doc.xml': DOC }, [
      { path: '/doc.xml', content: next },
    ])

    expect(result.reminder).toContain('- added after a:\n<p id="n">new</p>')
    expect(result.reminder).toContain('- removed b')
  })

  it('still diffs other files line by line', () => {
    const result = reconcileFiles({ '/selection.xml': 'one\n' }, [
      { path: '/selection.xml', content: 'two\n' },
    ])

    expect(result.reminder).toContain('-one')
    expect(result.reminder).toContain('+two')
  })

  it('points at embeds.read for an embedded file that changed', () => {
    const result = reconcileFiles({ '/embeds/x.excalidraw': 'v1' }, [
      { path: '/embeds/x.excalidraw', content: 'v2' },
    ])
    expect(result.reminder).toContain('embeds.read')
    expect(result.reminder).not.toContain('cat ')
  })

  it('reports a new version of an embedded file in one line, without a diff', () => {
    const result = reconcileFiles(
      { '/embeds/x.excalidraw': 'asset-1 https://cdn.example.test/v1.json' },
      [
        {
          path: '/embeds/x.excalidraw',
          content: 'asset-1 https://cdn.example.test/v2.json',
        },
      ],
    )

    expect(result.reminder).toContain('/embeds/x.excalidraw')
    expect(result.reminder).toContain('new version')
    expect(result.reminder).not.toContain('```diff')
    expect(result.reminder).not.toContain('v1.json')
    expect(result.known['/embeds/x.excalidraw']).toBe(
      'asset-1 https://cdn.example.test/v2.json',
    )
  })

  it('stays silent when a read file is unchanged', () => {
    const result = reconcileFiles({ '/doc.xml': DOC }, [
      { path: '/doc.xml', content: DOC },
    ])

    expect(result.reminder).toBeNull()
    expect(result.known).toEqual({ '/doc.xml': DOC })
  })

  it('diffs an attachable file against its known version after the first time', () => {
    const result = reconcileFiles({ '/selection.xml': '<p id="b">two</p>' }, [
      { path: '/selection.xml', content: '<p id="a">one</p>', attach: true },
    ])

    expect(result.reminder).toContain('-<p id="b">two</p>')
    expect(result.reminder).toContain('+<p id="a">one</p>')
  })
})

describe('recordFiles', () => {
  it('overwrites known versions with what the agent just read or wrote', () => {
    expect(
      recordFiles({ '/doc.xml': 'old', '/x': 'keep' }, [
        { path: '/doc.xml', content: 'new' },
      ]),
    ).toEqual({ '/doc.xml': 'new', '/x': 'keep' })
  })
})
