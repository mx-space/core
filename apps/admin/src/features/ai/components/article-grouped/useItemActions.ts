import { Pencil, Trash2 } from 'lucide-react'
import { useCallback, useMemo } from 'react'

import { useI18n } from '~/i18n'
import type { ListAction } from '~/ui/list-actions'

import { confirmItemAction } from '../../utils/confirm-overwrite'
import type { ArticleGroupedConfig } from './types'

interface UseItemActionsOptions<TItem> {
  config: ArticleGroupedConfig<TItem>
  onEdit: (item: TItem) => void
  onDelete: (item: TItem) => void
  onExtraAction: (item: TItem, run: (item: TItem) => Promise<unknown>) => void
}

interface UseItemActionsAPI<TItem> {
  keyboardActions: ReadonlyArray<ListAction<TItem>>
  rowActionsFor: (item: TItem) => ListAction<TItem>[]
}

export function useItemActions<TItem>(
  options: UseItemActionsOptions<TItem>,
): UseItemActionsAPI<TItem> {
  const { t } = useI18n()
  const { config, onEdit, onDelete, onExtraAction } = options
  const openLabel = t(config.itemOpenLabelKey ?? 'ai.action.edit')

  const keyboardActions = useMemo<ReadonlyArray<ListAction<TItem>>>(
    () => [
      {
        key: 'edit',
        label: openLabel,
        shortcut: 'Enter',
        run: (targets) => {
          const target = targets[0]
          if (target) onEdit(target)
        },
      },
      {
        key: 'delete',
        label: t('ai.action.delete'),
        shortcut: 'Backspace',
        danger: true,
        run: (targets) => {
          const target = targets[0]
          if (target) onDelete(target)
        },
      },
    ],
    [t, openLabel, onEdit, onDelete],
  )

  const rowActionsFor = useCallback(
    (item: TItem): ListAction<TItem>[] => [
      {
        icon: Pencil,
        key: 'edit',
        label: openLabel,
        run: () => onEdit(item),
      },
      ...(config.extraItemActions?.(item) ?? []).map<ListAction<TItem>>(
        (action) => ({
          danger: action.destructive,
          icon: action.icon,
          key: action.id,
          label: t(action.labelKey),
          run: async () => {
            const confirmed = await confirmItemAction(t, action, {
              kind: t(config.kindKey),
              lang: config.getLang(item),
            })
            if (confirmed) onExtraAction(item, action.run)
          },
        }),
      ),
      {
        danger: true,
        icon: Trash2,
        key: 'delete',
        label: t('ai.action.delete'),
        run: () => onDelete(item),
      },
    ],
    [config, onDelete, onEdit, onExtraAction, openLabel, t],
  )

  return { keyboardActions, rowActionsFor }
}
