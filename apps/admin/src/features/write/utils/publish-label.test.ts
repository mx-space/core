import { describe, expect, it } from 'vitest'

import { getPublishButtonState, isMetaPanelField } from './publish-label'

const ready = {
  canSubmit: true,
  conflictResolving: false,
  loading: false,
  saving: false,
}

describe('getPublishButtonState', () => {
  it('names the action after the publish operation', () => {
    expect(
      getPublishButtonState({ ...ready, operation: 'first-publish' }).labelKey,
    ).toBe('write.header.publish')
    expect(
      getPublishButtonState({ ...ready, operation: 'online-update' }).labelKey,
    ).toBe('write.publishProcess.updateOnline')
    expect(
      getPublishButtonState({ ...ready, operation: 'republish' }).labelKey,
    ).toBe('write.publishProcess.republish')
  })

  it('is enabled with no reason when ready', () => {
    expect(
      getPublishButtonState({ ...ready, operation: 'online-update' }),
    ).toMatchObject({ disabled: false, reasonKey: null })
  })

  it('explains why it is disabled, most urgent reason first', () => {
    expect(
      getPublishButtonState({
        ...ready,
        canSubmit: false,
        operation: 'online-update',
      }),
    ).toMatchObject({
      disabled: true,
      reasonKey: 'write.publish.blocked.noChanges',
    })
    expect(
      getPublishButtonState({
        ...ready,
        canSubmit: false,
        operation: 'online-update',
        saving: true,
      }).reasonKey,
    ).toBe('write.publish.blocked.saving')
    expect(
      getPublishButtonState({
        ...ready,
        conflictResolving: true,
        operation: 'first-publish',
      }).reasonKey,
    ).toBe('write.publish.blocked.conflict')
    expect(
      getPublishButtonState({
        ...ready,
        loading: true,
        operation: 'first-publish',
      }).reasonKey,
    ).toBe('write.publish.blocked.loading')
  })
})

describe('isMetaPanelField', () => {
  it('sends settings fields to the meta panel and body fields to the editor', () => {
    expect(isMetaPanelField('slug')).toBe(true)
    expect(isMetaPanelField('category')).toBe(true)
    expect(isMetaPanelField('title')).toBe(false)
    expect(isMetaPanelField('text')).toBe(false)
  })
})
