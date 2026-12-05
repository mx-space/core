import { FileText, Loader2 } from 'lucide-react'

import { useI18n } from '~/i18n'
import { Button } from '~/ui/primitives/button'
import { SelectField } from '~/ui/primitives/select'

import { importTypeOptions } from '../../constants'
import { ImportType } from '../../types/markdown'

interface ImportTopBarProps {
  hasData: boolean
  importType: ImportType
  importing: boolean
  onClear: () => void
  onImportTypeChange: (next: ImportType) => void
  onSubmit: () => void
  parsedCount: number
  totalChars: number
}

export function ImportTopBar(props: ImportTopBarProps) {
  const { t } = useI18n()

  const submitDisabled = !props.hasData || props.importing

  return (
    <>
      {props.hasData ? (
        <span className="hidden text-xs tabular-nums text-fg-subtle md:inline">
          {t('markdown.import.parsedCount', { count: props.parsedCount })} ·{' '}
          {props.totalChars.toLocaleString()}
        </span>
      ) : null}

      <label
        className="sr-only shrink-0 text-xs font-medium text-fg-subtle sm:not-sr-only"
        htmlFor="markdown-import-type"
      >
        {t('markdown.import.toLabel')}
      </label>
      <div className="w-24 shrink-0 sm:w-28">
        <SelectField<ImportType>
          id="markdown-import-type"
          onValueChange={props.onImportTypeChange}
          options={importTypeOptions.map((opt) => ({
            label: t(opt.labelKey),
            value: opt.value,
          }))}
          triggerClassName="h-8"
          value={props.importType}
        />
      </div>

      {props.hasData ? (
        <Button
          className="h-8 shrink-0 px-3 text-xs"
          onClick={props.onClear}
          type="button"
          variant="subtle"
        >
          {t('markdown.import.clear')}
        </Button>
      ) : null}

      <Button
        className="h-8 shrink-0 px-3 text-xs"
        disabled={submitDisabled}
        onClick={props.onSubmit}
        type="button"
      >
        {props.importing ? (
          <Loader2 aria-hidden="true" className="size-3.5 animate-spin" />
        ) : (
          <FileText aria-hidden="true" className="size-3.5" />
        )}
        {t('markdown.import.submitButton', {
          count: props.hasData ? props.parsedCount : 0,
        })}
      </Button>
    </>
  )
}
