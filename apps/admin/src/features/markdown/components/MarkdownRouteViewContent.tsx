import { useCallback } from 'react'
import { useSearchParams } from 'react-router'

import { useI18n } from '~/i18n'
import { AppPage, PageHeader } from '~/ui/layout/page-layout'
import { PageTabRow } from '~/ui/layout/page-tab-row'

import { useMarkdownImport } from '../hooks/use-markdown-import'
import { ExportPanel } from './export/ExportPanel'
import { ImportSection } from './import/ImportSection'
import { ImportTopBar } from './import/ImportTopBar'
import type { MarkdownView } from './MarkdownViewTabs'
import { MarkdownViewTabs } from './MarkdownViewTabs'

const VIEW_PARAM = 'tab'

function readView(searchParams: URLSearchParams): MarkdownView {
  return searchParams.get(VIEW_PARAM) === 'export' ? 'export' : 'import'
}

export function MarkdownRouteViewContent() {
  const { t } = useI18n()
  const [searchParams, setSearchParams] = useSearchParams()
  const view = readView(searchParams)
  const state = useMarkdownImport()

  const setView = useCallback(
    (next: MarkdownView) => {
      setSearchParams(
        (current) => {
          const params = new URLSearchParams(current)
          if (next === 'import') params.delete(VIEW_PARAM)
          else params.set(VIEW_PARAM, next)
          return params
        },
        { replace: true },
      )
    },
    [setSearchParams],
  )

  return (
    <AppPage>
      <PageHeader description={t('markdown.subtitle')} />
      <PageTabRow
        trailing={
          view === 'import' ? (
            <ImportTopBar
              hasData={state.parsedItems.length > 0}
              importType={state.importType}
              importing={state.importing}
              onClear={state.handleClear}
              onImportTypeChange={state.setImportType}
              onSubmit={() => void state.handleSubmit()}
              parsedCount={state.parsedItems.length}
              totalChars={state.totalChars}
            />
          ) : null
        }
      >
        <MarkdownViewTabs onChange={setView} value={view} />
      </PageTabRow>

      {view === 'import' ? (
        <ImportSection
          editedMetaByFilename={state.editedMetaByFilename}
          failedSet={state.failedSet}
          failureReasons={state.failureReasons}
          invalidSet={state.invalidSet}
          onAppend={(files) => void state.handleAppend(files)}
          onEdit={state.handleEdit}
          onRemove={state.handleRemove}
          onResetEdits={state.handleResetEdits}
          onSelect={state.handleSelect}
          parsedItems={state.parsedItems}
          parsing={state.parsing}
          selectedFilename={state.selectedFilename}
          totalChars={state.totalChars}
        />
      ) : (
        <ExportPanel />
      )}
    </AppPage>
  )
}
