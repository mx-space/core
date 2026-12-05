import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { BookOpenText, Pencil, RefreshCw, Sparkles, Trash2 } from 'lucide-react'
import { useMemo } from 'react'
import { toast } from 'sonner'

import type { TranslationEntry, TranslationEntryKeyPath } from '~/api/ai'
import {
  deleteTranslationEntry,
  generateTranslationEntries,
  getTranslationEntries,
  updateTranslationEntry,
} from '~/api/ai'
import { useUrlListState } from '~/features/_shared/hooks/use-url-list-state'
import { useI18n } from '~/i18n'
import { adminQueryKeys } from '~/query/keys'
import { CompactPagination } from '~/ui/data/compact-pagination'
import { confirmDialog } from '~/ui/feedback/confirm'
import { fieldsDialog } from '~/ui/feedback/fields-dialog'
import { FocusScope } from '~/ui/focus-scope'
import { PageHeader } from '~/ui/layout/page-layout'
import { PageTabRow } from '~/ui/layout/page-tab-row'
import type { ListAction } from '~/ui/list-actions'
import { EmptyState } from '~/ui/patterns/EmptyState'
import { Button } from '~/ui/primitives/button'
import { Scroll } from '~/ui/primitives/scroll'
import { SelectField } from '~/ui/primitives/select'
import { TextInput } from '~/ui/primitives/text-field'

import {
  GroupedResourceSkeleton,
  ResourceEmpty,
  ResourceError,
} from '../components/GroupedResourceStates'
import { TranslationEntriesTable } from '../components/TranslationEntriesTable'
import { translationEntryKeyPathOptions } from '../constants'
import { getErrorMessage } from '../utils/ai'

const FOCUS_SCOPE_ID = 'ai-translation-entries'
const PAGE_SIZE = 50

function readPositiveInt(value: null | string) {
  const n = Number(value)
  return Number.isInteger(n) && n > 0 ? n : 1
}

function isKeyPath(value: string): value is TranslationEntryKeyPath {
  return (translationEntryKeyPathOptions as readonly string[]).includes(value)
}

interface TranslationEntriesUrlState {
  keyPath: TranslationEntryKeyPath | ''
  lang: string
  page: number
}

function writeTranslationEntriesUrlState(state: TranslationEntriesUrlState) {
  const next = new URLSearchParams()
  if (state.page > 1) next.set('page', String(state.page))
  if (state.keyPath) next.set('keyPath', state.keyPath)
  if (state.lang) next.set('lang', state.lang)
  return next
}

export function AiTranslationEntriesRouteView() {
  const { t } = useI18n()
  const queryClient = useQueryClient()
  const urlStateOptions = useMemo(
    () => ({
      read: (searchParams: URLSearchParams): TranslationEntriesUrlState => {
        const rawKeyPath = searchParams.get('keyPath') ?? ''
        return {
          keyPath: rawKeyPath && isKeyPath(rawKeyPath) ? rawKeyPath : '',
          lang: searchParams.get('lang') ?? '',
          page: readPositiveInt(searchParams.get('page')),
        }
      },
      write: writeTranslationEntriesUrlState,
    }),
    [],
  )
  const [urlState, setUrlState] = useUrlListState(urlStateOptions)
  const { keyPath, lang, page } = urlState

  const params = {
    keyPath: keyPath || undefined,
    lang: lang.trim() || undefined,
    page,
    size: PAGE_SIZE,
  }

  const query = useQuery({
    placeholderData: (previous) => previous,
    queryFn: () => getTranslationEntries(params),
    queryKey: adminQueryKeys.ai.translationEntries(params),
  })

  const entries = query.data?.data ?? []
  const total = query.data?.pagination.total ?? entries.length
  const pageCount = Math.max(1, Math.ceil(total / PAGE_SIZE))

  const invalidate = async () => {
    await queryClient.invalidateQueries({
      queryKey: adminQueryKeys.ai.translationEntriesRoot,
    })
  }

  const generateMutation = useMutation({
    mutationFn: () => generateTranslationEntries(),
    onError: (error: unknown) =>
      toast.error(getErrorMessage(error, t('ai.toast.entryGenerateFailed'))),
    onSuccess: async (result) => {
      toast.success(
        t('ai.toast.entryGenerated', {
          created: result.created,
          skipped: result.skipped,
        }),
      )
      await invalidate()
    },
  })

  const updateMutation = useMutation({
    mutationFn: ({
      id,
      translatedText,
    }: {
      id: TranslationEntry['id']
      translatedText: string
    }) => updateTranslationEntry(id, { translatedText }),
    onError: (error: unknown) =>
      toast.error(getErrorMessage(error, t('ai.toast.entrySaveFailed'))),
    onSuccess: async () => {
      toast.success(t('ai.toast.entrySaved'))
      await invalidate()
    },
  })

  const editEntry = async (entry: TranslationEntry) => {
    const values = await fieldsDialog({
      fields: [
        {
          defaultValue: entry.translatedText,
          label: t('ai.edit.translatedTextPrompt'),
          multiline: true,
          name: 'translatedText',
        },
      ],
      title: t('common.edit'),
    })
    if (values) {
      updateMutation.mutate({
        id: entry.id,
        translatedText: values.translatedText,
      })
    }
  }

  const deleteMutation = useMutation({
    mutationFn: deleteTranslationEntry,
    onError: (error: unknown) =>
      toast.error(getErrorMessage(error, t('ai.toast.entryDeleteFailed'))),
    onSuccess: async () => {
      toast.success(t('ai.toast.entryDeleted'))
      await invalidate()
    },
  })

  const confirmAndDelete = async (entry: TranslationEntry) => {
    const ok = await confirmDialog({
      destructive: true,
      title: t('ai.confirm.deleteEntry'),
    })
    if (ok) deleteMutation.mutate(entry.id)
  }

  const rowActions: ListAction<TranslationEntry>[] = [
    {
      available: () => !updateMutation.isPending,
      icon: Pencil,
      key: 'edit',
      label: t('ai.action.edit'),
      run: ([entry]) => {
        if (entry) void editEntry(entry)
      },
    },
    {
      available: () => !deleteMutation.isPending,
      danger: true,
      icon: Trash2,
      key: 'delete',
      label: t('ai.action.delete'),
      run: ([entry]) => {
        if (entry) void confirmAndDelete(entry)
      },
    },
  ]

  const keyPathOptions = [
    { label: t('ai.filter.allKeyPath'), value: '' },
    ...translationEntryKeyPathOptions.map((option) => ({
      label: option,
      value: option,
    })),
  ]

  const wholeEmpty = query.isSuccess && total === 0 && !keyPath && !lang.trim()

  return (
    <FocusScope
      className="outline-hidden flex h-full min-h-0 flex-col bg-background"
      id={FOCUS_SCOPE_ID}
    >
      <PageHeader
        actions={[
          {
            disabled: generateMutation.isPending,
            icon: Sparkles,
            kind: 'button',
            label: t('ai.action.generateEntries'),
            onClick: () => generateMutation.mutate(),
          },
          {
            disabled: query.isFetching,
            icon: RefreshCw,
            iconOnly: true,
            kind: 'button',
            label: t('common.refresh'),
            onClick: () => void query.refetch(),
          },
        ]}
        count={query.isSuccess ? total : undefined}
      />

      {wholeEmpty ? null : (
        <PageTabRow>
          <SelectField
            aria-label={t('ai.filter.keyPathAria')}
            onValueChange={(value) => {
              setUrlState((current) => ({
                ...current,
                keyPath: isKeyPath(value) ? value : '',
                page: 1,
              }))
            }}
            options={keyPathOptions}
            triggerClassName="w-40"
            value={keyPath}
          />
          <TextInput
            aria-label={t('ai.filter.langPlaceholder')}
            className="w-28"
            controlClassName="h-8"
            onChange={(value) => {
              setUrlState((current) => ({ ...current, lang: value, page: 1 }))
            }}
            placeholder={t('ai.filter.langPlaceholder')}
            value={lang}
          />
        </PageTabRow>
      )}

      {wholeEmpty ? (
        <div className="flex min-h-0 flex-1 items-center justify-center px-6">
          <EmptyState
            action={
              <Button
                disabled={generateMutation.isPending}
                onClick={() => generateMutation.mutate()}
                type="button"
                variant="secondary"
              >
                {t('ai.action.generateEntries')}
              </Button>
            }
            icon={BookOpenText}
            title={t('ai.translation.entriesEmpty')}
          />
        </div>
      ) : (
        <Scroll className="min-h-0 flex-1" orientation="both">
          {query.isLoading && entries.length === 0 ? (
            <GroupedResourceSkeleton />
          ) : query.isError ? (
            <ResourceError onRetry={() => void query.refetch()} />
          ) : entries.length === 0 ? (
            <ResourceEmpty label={t('ai.tab.entries')} />
          ) : (
            <TranslationEntriesTable actions={rowActions} entries={entries} />
          )}
        </Scroll>
      )}

      {pageCount > 1 ? (
        <div className="flex shrink-0 items-center justify-between gap-3 border-t border-border px-4 py-2">
          <span className="text-xs tabular-nums text-fg-muted">
            {t('ai.page.pageIndex', { page })}
          </span>
          <CompactPagination
            onPageChange={(nextPage) => setUrlState({ page: nextPage })}
            onPageSizeChange={() => undefined}
            page={page}
            pageCount={pageCount}
            pageSize={PAGE_SIZE}
            pageSizes={[PAGE_SIZE]}
          />
        </div>
      ) : null}
    </FocusScope>
  )
}
