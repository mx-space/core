import { Folder, Search } from 'lucide-react'
import type { RefObject } from 'react'

import { useI18n } from '~/i18n'
import { PageTabRow } from '~/ui/layout/page-tab-row'
import { TextInput } from '~/ui/primitives/text-field'

interface SnippetsTabRowProps {
  onResetPrefix: () => void
  onSearchChange: (value: string) => void
  onSearchExit: () => void
  search: string
  searchInputRef: RefObject<HTMLInputElement | null>
  selectedPrefix: string
}

export function SnippetsTabRow(props: SnippetsTabRowProps) {
  const { t } = useI18n()
  const prefixLabel = props.selectedPrefix || t('snippets.list.root')

  return (
    <PageTabRow
      trailing={
        <button
          className="flex h-8 max-w-56 items-center gap-1.5 rounded-sm px-2 text-xs text-fg-muted transition-colors hover:bg-surface-inset hover:text-fg"
          onClick={props.onResetPrefix}
          title={prefixLabel}
          type="button"
        >
          <Folder aria-hidden="true" className="size-3.5 shrink-0" />
          <span className="min-w-0 truncate">{prefixLabel}</span>
        </button>
      }
    >
      <div className="relative flex w-full max-w-sm items-center">
        <Search
          aria-hidden="true"
          className="pointer-events-none absolute left-1.5 size-3.5 text-fg-subtle"
        />
        <TextInput
          aria-label={t('snippets.list.searchPlaceholder')}
          controlClassName="h-8 border-0 bg-transparent pl-7 text-sm shadow-none focus:border-0 focus:ring-0 focus:shadow-none"
          onChange={props.onSearchChange}
          onKeyDown={(event) => {
            if (event.key !== 'Escape') return
            event.preventDefault()
            if (props.search) {
              props.onSearchChange('')
              return
            }
            props.searchInputRef.current?.blur()
            props.onSearchExit()
          }}
          placeholder={t('snippets.list.searchPlaceholder')}
          ref={props.searchInputRef}
          value={props.search}
        />
      </div>
    </PageTabRow>
  )
}
