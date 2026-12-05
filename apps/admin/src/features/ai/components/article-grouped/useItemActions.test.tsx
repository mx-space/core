import { Languages, RefreshCw } from 'lucide-react'
import { act, createElement } from 'react'
import type { Root } from 'react-dom/client'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { I18nProvider } from '~/i18n'
import { confirmDialog } from '~/ui/feedback/confirm'
import type { ListAction } from '~/ui/list-actions'

import type { ArticleGroupedConfig, ItemAction } from './types'
import { useItemActions } from './useItemActions'

vi.mock('~/ui/feedback/confirm', () => ({ confirmDialog: vi.fn() }))

interface Row {
  id: string
}

let root: Root | undefined
let container: HTMLDivElement | undefined

beforeEach(() => vi.mocked(confirmDialog).mockReset())

afterEach(() => {
  act(() => root?.unmount())
  container?.remove()
})

const regenerate: ItemAction<Row> = {
  icon: RefreshCw,
  id: 'regenerate',
  labelKey: 'ai.action.regenerate',
  overwrites: true,
  run: async () => {},
}

const translate: ItemAction<Row> = {
  icon: Languages,
  id: 'translate',
  labelKey: 'ai.insights.translateLabel',
  run: async () => {},
}

function rowActions(onExtraAction: () => void) {
  const handle: { current?: (item: Row) => ListAction<Row>[] } = {}
  const config = {
    extraItemActions: () => [translate, regenerate],
    getLang: () => 'en-US',
    kindKey: 'ai.tts.kind',
  } as unknown as ArticleGroupedConfig<Row>
  function Probe() {
    handle.current = useItemActions<Row>({
      config,
      onDelete: () => {},
      onEdit: () => {},
      onExtraAction,
    }).rowActionsFor
    return null
  }
  container = document.createElement('div')
  document.body.append(container)
  root = createRoot(container)
  act(() => {
    root!.render(createElement(I18nProvider, null, createElement(Probe)))
  })
  const item = { id: 'row-1' }
  return (key: string) =>
    act(async () => {
      await handle.current!(item)
        .find((action) => action.key === key)!
        .run([item])
    })
}

describe('useItemActions', () => {
  it('asks before regenerating an existing result and stops when declined', async () => {
    vi.mocked(confirmDialog).mockResolvedValue(false)
    const onExtraAction = vi.fn()
    const run = rowActions(onExtraAction)

    await run('regenerate')

    expect(confirmDialog).toHaveBeenCalledTimes(1)
    expect(onExtraAction).not.toHaveBeenCalled()
  })

  it('regenerates once the overwrite is confirmed', async () => {
    vi.mocked(confirmDialog).mockResolvedValue(true)
    const onExtraAction = vi.fn()
    const run = rowActions(onExtraAction)

    await run('regenerate')

    expect(onExtraAction).toHaveBeenCalledTimes(1)
  })

  it('runs actions that create something new without asking', async () => {
    const onExtraAction = vi.fn()
    const run = rowActions(onExtraAction)

    await run('translate')

    expect(confirmDialog).not.toHaveBeenCalled()
    expect(onExtraAction).toHaveBeenCalledTimes(1)
  })
})
