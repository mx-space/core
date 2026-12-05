import { Check, FolderPlus, X } from 'lucide-react'

import { useI18n } from '~/i18n'
import { Button } from '~/ui/primitives/button'
import { TextInput } from '~/ui/primitives/text-field'

interface SnippetFolderDraftFormProps {
  name: string
  onCancel: () => void
  onChange: (name: string) => void
  onCommit: () => void
}

export function SnippetFolderDraftForm(props: SnippetFolderDraftFormProps) {
  const { t } = useI18n()
  return (
    <form
      className="flex shrink-0 items-center gap-1.5 border-b border-border px-2 py-1.5"
      onSubmit={(event) => {
        event.preventDefault()
        props.onCommit()
      }}
    >
      <FolderPlus
        aria-hidden="true"
        className="size-3.5 shrink-0 text-fg-subtle"
      />
      <TextInput
        autoFocus
        controlClassName="h-7 min-w-0 flex-1 border-0 bg-transparent px-2 text-xs shadow-none focus:border-0 focus:ring-0 focus:shadow-none"
        onChange={props.onChange}
        onKeyDown={(event) => {
          if (event.key === 'Escape') {
            event.preventDefault()
            props.onCancel()
          }
        }}
        placeholder={t('snippets.list.newFolderPlaceholder')}
        value={props.name}
      />
      <Button
        aria-label={t('snippets.list.confirmFolder')}
        className="h-7 w-7"
        disabled={!props.name.trim()}
        iconOnly
        title={t('snippets.list.confirmFolder')}
        type="submit"
        variant="secondary"
      >
        <Check aria-hidden="true" className="size-3.5" />
      </Button>
      <Button
        aria-label={t('snippets.list.cancelFolder')}
        className="h-7 w-7"
        iconOnly
        onClick={props.onCancel}
        title={t('snippets.list.cancelFolder')}
        type="button"
        variant="ghost"
      >
        <X aria-hidden="true" className="size-3.5" />
      </Button>
    </form>
  )
}
