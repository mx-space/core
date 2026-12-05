import type { NavigateOptions } from 'react-router'

import type { ReaderModel } from '~/api/readers'
import type { Pager } from '~/models/base'
import { FocusScope } from '~/ui/focus-scope'
import type { ListAction } from '~/ui/list-actions'
import { useListKeyboard } from '~/ui/list-actions'
import { Scroll } from '~/ui/primitives/scroll'

import { ReaderListRow } from './ReaderListRow'
import { ReadersListEmpty } from './ReadersListEmpty'
import { ReadersListSkeleton } from './ReadersListSkeleton'
import { ReadersPaginationFooter } from './ReadersPaginationFooter'

const FOCUS_SCOPE_ID = 'readers-list'

interface ReadersListPanelProps {
  actions: ReadonlyArray<ListAction<ReaderModel>>
  readers: ReaderModel[]
  pagination: Pager | undefined
  isLoading: boolean
  detailId: string | null
  onSelect: (reader: ReaderModel, options?: NavigateOptions) => void
  hasFilters: boolean
  resetKey: string
  page: number
  onPageChange: (page: number) => void
}

export function ReadersListPanel(props: ReadersListPanelProps) {
  const { readers } = props

  useListKeyboard<ReaderModel>({
    actions: [
      {
        key: 'open',
        label: 'Open',
        shortcut: 'Enter',
        run: (targets) => {
          const target = targets[0]
          if (target) props.onSelect(target)
        },
      },
    ],
    getId: (reader) => reader.id,
    items: readers,
    onItemFocus: (id) => {
      const reader = readers.find((item) => item.id === id)
      if (reader) props.onSelect(reader, { replace: true })
    },
    resetOn: [props.resetKey],
    scopeId: FOCUS_SCOPE_ID,
  })

  const showSkeleton = props.isLoading && readers.length === 0
  const showEmpty = !props.isLoading && readers.length === 0

  return (
    <FocusScope
      className="outline-hidden flex h-full min-h-0 flex-col"
      id={FOCUS_SCOPE_ID}
    >
      <Scroll className="flex-1">
        {showSkeleton ? (
          <ReadersListSkeleton />
        ) : showEmpty ? (
          <ReadersListEmpty hasSearch={props.hasFilters} />
        ) : (
          readers.map((reader) => (
            <ReaderListRow
              actions={props.actions}
              key={reader.id}
              onSelect={() => props.onSelect(reader)}
              reader={reader}
              selected={props.detailId === reader.id}
            />
          ))
        )}
      </Scroll>

      {props.pagination ? (
        <ReadersPaginationFooter
          onPageChange={props.onPageChange}
          page={props.page}
          pagination={props.pagination}
        />
      ) : null}
    </FocusScope>
  )
}
