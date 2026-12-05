import { useMemo } from 'react'

import { useI18n } from '~/i18n'
import type { TranslationKey } from '~/i18n/types'
import type { ShortcutItem } from '~/ui/keyboard-shortcut-overlay'
import { useRegisterShortcuts } from '~/ui/keyboard-shortcut-overlay'

type ShortcutGroup =
  'action' | 'composer' | 'global' | 'navigation' | 'selection'

const COMMENT_SHORTCUTS: ReadonlyArray<
  [group: ShortcutGroup, key: string, label: string, hint: TranslationKey]
> = [
  ['navigation', 'nav-j', 'j', 'comments.shortcuts.nav.next'],
  ['navigation', 'nav-k', 'k', 'comments.shortcuts.nav.previous'],
  ['navigation', 'nav-enter', '↵', 'comments.shortcuts.nav.open'],
  ['navigation', 'nav-search', '/', 'comments.shortcuts.nav.search'],
  ['navigation', 'nav-gu', 'g u', 'comments.shortcuts.nav.unread'],
  ['navigation', 'nav-gr', 'g r', 'comments.shortcuts.nav.read'],
  ['navigation', 'nav-gj', 'g j', 'comments.shortcuts.nav.junk'],
  ['navigation', 'nav-gw', 'g w', 'comments.shortcuts.nav.whispers'],
  ['navigation', 'nav-ga', 'g a', 'comments.shortcuts.nav.awaiting'],
  ['navigation', 'nav-gl', 'g l', 'comments.shortcuts.nav.all'],
  ['selection', 'sel-space', 'Space', 'comments.shortcuts.sel.toggle'],
  ['selection', 'sel-x', 'x', 'comments.shortcuts.sel.check'],
  ['selection', 'sel-shift-j', '⇧j', 'comments.shortcuts.sel.rangeDown'],
  ['selection', 'sel-shift-k', '⇧k', 'comments.shortcuts.sel.rangeUp'],
  ['selection', 'sel-mod-a', '⌘a', 'comments.shortcuts.sel.all'],
  ['selection', 'sel-esc', 'Esc', 'comments.shortcuts.sel.clear'],
  ['action', 'act-e', 'E', 'comments.shortcuts.act.markRead'],
  ['action', 'act-alt-e', '⌥E', 'comments.shortcuts.act.markReadNext'],
  ['action', 'act-s', 'S', 'comments.shortcuts.act.markJunk'],
  ['action', 'act-alt-s', '⌥S', 'comments.shortcuts.act.markJunkNext'],
  ['action', 'act-del', '⌫', 'comments.shortcuts.act.delete'],
  ['composer', 'comp-r', 'r', 'comments.shortcuts.composer.reply'],
  ['composer', 'comp-send', '⌘↵', 'comments.shortcuts.composer.send'],
  ['composer', 'comp-esc', 'Esc', 'comments.shortcuts.composer.discard'],
  ['global', 'global-?', '?', 'comments.shortcuts.global.overlay'],
]

export function useRegisterCommentShortcuts() {
  const { t } = useI18n()
  const items = useMemo<ReadonlyArray<ShortcutItem>>(
    () =>
      COMMENT_SHORTCUTS.map(([group, key, label, hint]) => ({
        group: t(`comments.shortcuts.group.${group}` as const),
        hint: t(hint),
        key,
        label,
      })),
    [t],
  )
  useRegisterShortcuts(items)
}
