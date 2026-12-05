import { describe, expect, it } from 'vitest'

import {
  findActiveSectionKey,
  getSectionKey,
  isSectionOpen,
  toggleSection,
} from './sidebar-accordion'

const sections = [
  { items: ['dashboard'] },
  { items: ['posts', 'notes'], titleKey: 'shell.nav.content' },
  { items: ['ai', 'enrichment'], titleKey: 'shell.nav.intelligence' },
]

describe('sidebar accordion', () => {
  it('keys untitled sections by position', () => {
    expect(getSectionKey(sections[0], 0)).toBe('section-0')
    expect(getSectionKey(sections[1], 1)).toBe('shell.nav.content')
  })

  it('finds the section that holds the active item', () => {
    expect(
      findActiveSectionKey(sections, (item) => item === 'enrichment'),
    ).toBe('shell.nav.intelligence')
    expect(findActiveSectionKey(sections, () => false)).toBeNull()
  })

  it('keeps one titled section open and untitled sections always open', () => {
    expect(isSectionOpen(sections[0], 0, null)).toBe(true)
    expect(isSectionOpen(sections[1], 1, 'shell.nav.content')).toBe(true)
    expect(isSectionOpen(sections[2], 2, 'shell.nav.content')).toBe(false)
  })

  it('opens a closed section and closes the open one on toggle', () => {
    expect(toggleSection('shell.nav.content', 'shell.nav.intelligence')).toBe(
      'shell.nav.intelligence',
    )
    expect(toggleSection('shell.nav.content', 'shell.nav.content')).toBeNull()
  })
})
