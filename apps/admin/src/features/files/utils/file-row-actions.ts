import { Copy, ExternalLink, Trash2 } from 'lucide-react'
import { toast } from 'sonner'

import type { TranslationKey } from '~/i18n/types'
import type { ListAction } from '~/ui/list-actions'

import type { FileRowItem } from './adapters'

type Translator = (key: TranslationKey) => string

export async function copyFileLink(url: string, t: Translator) {
  try {
    await navigator.clipboard.writeText(url)
    toast.success(t('files.toast.copied'))
  } catch {
    toast.error(t('files.toast.copyFailed'))
  }
}

export function buildFileRowActions<TRaw>(args: {
  onDelete: (item: FileRowItem<TRaw>) => void
  onOpen: (item: FileRowItem<TRaw>) => void
  t: Translator
}): ListAction<FileRowItem<TRaw>>[] {
  const { onDelete, onOpen, t } = args
  return [
    {
      key: 'open',
      label: t('files.action.viewDetails'),
      run: (targets) => onOpen(targets[0]),
      shortcut: 'Enter',
      shortcutLabel: '↵',
    },
    {
      icon: Copy,
      key: 'copy-link',
      label: t('files.action.copyLink'),
      run: (targets) => void copyFileLink(targets[0].url, t),
    },
    {
      icon: ExternalLink,
      key: 'open-original',
      label: t('files.action.openInNewTab'),
      run: (targets) => {
        window.open(targets[0].url, '_blank', 'noopener,noreferrer')
      },
    },
    {
      danger: true,
      icon: Trash2,
      key: 'delete',
      label: t('common.delete'),
      run: (targets) => onDelete(targets[0]),
      shortcut: 'Backspace',
      shortcutLabel: '⌫',
    },
  ]
}
