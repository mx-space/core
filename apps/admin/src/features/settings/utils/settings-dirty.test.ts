import { describe, expect, it } from 'vitest'

import { groupDirtyKeys, restoreKeys } from './settings-dirty'

const origin = {
  seo: { title: 'Blog' },
  url: { webUrl: 'https://a.dev' },
  mailOptions: { enable: false },
}

describe('settings group dirty state', () => {
  it('counts only the sections of the active group', () => {
    const configs = {
      ...origin,
      seo: { title: 'Blog 2' },
      mailOptions: { enable: true },
    }
    expect(groupDirtyKeys(origin, configs, ['seo', 'url'])).toEqual(['seo'])
    expect(groupDirtyKeys(origin, configs, ['mailOptions'])).toEqual([
      'mailOptions',
    ])
  })

  it('is clean when the group matches its origin', () => {
    expect(groupDirtyKeys(origin, { ...origin }, ['seo', 'url'])).toEqual([])
  })

  it('restores only the given sections and keeps edits elsewhere', () => {
    const configs = {
      ...origin,
      seo: { title: 'Blog 2' },
      mailOptions: { enable: true },
    }
    const restored = restoreKeys(configs, origin, ['seo', 'url'])
    expect(restored.seo).toEqual({ title: 'Blog' })
    expect(restored.mailOptions).toEqual({ enable: true })
    expect(restored.seo).not.toBe(origin.seo)
  })
})
