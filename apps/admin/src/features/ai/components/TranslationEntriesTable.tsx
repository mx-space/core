import type { TranslationEntry } from '~/api/ai'
import { Code, SmallBadge } from '~/features/tasks/components/TaskPrimitives'
import { useI18n } from '~/i18n'
import type { ListAction } from '~/ui/list-actions'
import { buildMenuItemsFromActions, RowActions } from '~/ui/list-actions'
import { ContextMenuTrigger } from '~/ui/overlay/context-menu'

export function TranslationEntriesTable(props: {
  actions: ListAction<TranslationEntry>[]
  entries: TranslationEntry[]
}) {
  const { t } = useI18n()
  return (
    <table className="w-full min-w-[860px] text-sm">
      <thead className="border-b border-border text-left text-xs text-fg-subtle">
        <tr>
          <th className="px-4 py-2 font-medium">
            {t('ai.translation.column.path')}
          </th>
          <th className="px-4 py-2 font-medium">
            {t('ai.translation.column.lang')}
          </th>
          <th className="px-4 py-2 font-medium">
            {t('ai.translation.column.source')}
          </th>
          <th className="px-4 py-2 font-medium">
            {t('ai.translation.column.translated')}
          </th>
          <th className="w-24 px-4 py-2">
            <span className="sr-only">
              {t('ai.translation.column.actions')}
            </span>
          </th>
        </tr>
      </thead>
      <tbody className="divide-y divide-border">
        {props.entries.map((entry) => (
          <ContextMenuTrigger
            items={() => buildMenuItemsFromActions(props.actions, entry)}
            key={entry.id}
          >
            <tr className="group transition-colors hover:bg-surface-inset data-popup-open:bg-surface-inset">
              <td className="px-4 py-2 align-top">
                <Code>{entry.keyPath}</Code>
              </td>
              <td className="px-4 py-2 align-top">
                <SmallBadge tone="info">{entry.lang}</SmallBadge>
              </td>
              <td className="max-w-xs px-4 py-2 align-top text-fg">
                {entry.sourceText}
              </td>
              <td className="max-w-md px-4 py-2 align-top text-fg">
                {entry.translatedText || '-'}
              </td>
              <td className="px-4 py-1 align-top">
                <RowActions
                  actions={props.actions}
                  className="justify-end"
                  target={entry}
                />
              </td>
            </tr>
          </ContextMenuTrigger>
        ))}
      </tbody>
    </table>
  )
}
