import type { MetaEdits } from '../../hooks/use-markdown-import'
import type { ParsedItem } from '../../types/markdown'

import { DESKTOP_MEDIA_QUERY, useMediaQuery } from '~/hooks/use-media-query'
import { useI18n } from '~/i18n'
import { Button } from '~/ui/primitives/button'

import { DropZone } from './DropZone'
import { FileQueueList } from './FileQueueList'
import { ImportOverview } from './ImportOverview'
import { ParsedPreviewPane } from './ParsedPreviewPane'

interface ImportSectionProps {
  editedMetaByFilename: Record<string, MetaEdits>
  failedSet: Set<string>
  failureReasons: Record<string, string>
  invalidSet: Set<string>
  onAppend: (files: File[]) => void
  onEdit: (filename: string, partial: MetaEdits) => void
  onRemove: (filename: string) => void
  onResetEdits: (filename: string) => void
  onSelect: (filename: string) => void
  parsedItems: ParsedItem[]
  parsing: boolean
  selectedFilename: null | string
  totalChars: number
}

export function ImportSection(props: ImportSectionProps) {
  const { t } = useI18n()
  const isDesktop = useMediaQuery(DESKTOP_MEDIA_QUERY)
  const hasData = props.parsedItems.length > 0
  const editedSet = new Set(Object.keys(props.editedMetaByFilename))

  const selectedItem = props.selectedFilename
    ? (props.parsedItems.find((it) => it.filename === props.selectedFilename) ??
      null)
    : null

  const previewPane = selectedItem ? (
    <ParsedPreviewPane
      edits={props.editedMetaByFilename[selectedItem.filename]}
      failed={props.failedSet.has(selectedItem.filename)}
      failureReason={props.failureReasons[selectedItem.filename]}
      invalid={props.invalidSet.has(selectedItem.filename)}
      item={selectedItem}
      onEdit={props.onEdit}
      onRemove={props.onRemove}
      onResetEdits={props.onResetEdits}
    />
  ) : (
    <ImportOverview
      editedCount={editedSet.size}
      failedCount={props.failedSet.size}
      fileCount={props.parsedItems.length}
      totalChars={props.totalChars}
    />
  )

  const queueList = (
    <FileQueueList
      editedSet={editedSet}
      failedSet={props.failedSet}
      items={props.parsedItems}
      onAppend={props.onAppend}
      onRemove={props.onRemove}
      onResetEdits={props.onResetEdits}
      onSelect={props.onSelect}
      parsing={props.parsing}
      selectedFilename={props.selectedFilename}
    />
  )

  if (!hasData) {
    return (
      <section className="flex min-h-0 flex-1 p-4">
        <DropZone
          mode="large"
          onFiles={props.onAppend}
          parsing={props.parsing}
        />
      </section>
    )
  }

  if (isDesktop) {
    return (
      <section className="grid min-h-0 flex-1 grid-cols-[320px_minmax(0,1fr)]">
        <div className="min-h-0 border-r border-border">{queueList}</div>
        <div className="min-h-0 bg-surface-card">{previewPane}</div>
      </section>
    )
  }

  return (
    <section className="flex min-h-0 flex-1 flex-col">
      {props.selectedFilename ? (
        <div className="flex h-full min-h-0 flex-col">
          <div className="flex h-10 shrink-0 items-center gap-2 border-b border-border px-3">
            <Button
              className="h-8 px-2 text-xs"
              onClick={() => props.onSelect('')}
              type="button"
              variant="subtle"
            >
              ←{' '}
              {t('markdown.import.filesCount', {
                count: props.parsedItems.length,
              })}
            </Button>
          </div>
          <div className="min-h-0 flex-1">{previewPane}</div>
        </div>
      ) : (
        queueList
      )}
    </section>
  )
}
