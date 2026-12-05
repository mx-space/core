import { Code2, Loader2, Plus } from 'lucide-react'

import { useI18n } from '~/i18n'
import { EmptyState } from '~/ui/patterns/EmptyState'
import { Button } from '~/ui/primitives/button'

export function SnippetSkeleton() {
  return (
    <div className="divide-y divide-border">
      {Array.from({ length: 8 }).map((_, index) => (
        <div className="px-4 py-3" key={index}>
          <div className="h-4 w-1/2 animate-pulse rounded bg-surface-inset" />
          <div className="mt-3 h-3 w-2/3 animate-pulse rounded bg-surface-inset" />
        </div>
      ))}
    </div>
  )
}

export function SnippetsPageEmpty(props: { onCreate: () => void }) {
  const { t } = useI18n()
  return (
    <div className="flex h-full items-center justify-center p-6">
      <EmptyState
        action={
          <Button onClick={props.onCreate} type="button" variant="secondary">
            <Plus aria-hidden="true" className="size-4" />
            {t('snippets.action.createSnippet')}
          </Button>
        }
        className="w-full max-w-md"
        description={t('snippets.emptyDescription')}
        icon={Code2}
        title={t('snippets.empty')}
      />
    </div>
  )
}

export function SnippetDetailLoading() {
  const { t } = useI18n()
  return (
    <div className="flex h-full min-h-[24rem] flex-col items-center justify-center px-4 text-center">
      <Loader2
        aria-hidden="true"
        className="size-8 animate-spin text-fg-subtle"
      />
      <p className="mt-3 text-sm text-fg-subtle">
        {t('snippets.detail.loading')}
      </p>
    </div>
  )
}

export function SnippetDetailNotFound(props: { onBack: () => void }) {
  const { t } = useI18n()
  return (
    <div className="flex h-full min-h-[24rem] flex-col items-center justify-center gap-3 px-4 text-center">
      <Code2 aria-hidden="true" className="size-8 text-fg-subtle" />
      <p className="text-sm text-fg-subtle">{t('snippets.detail.notFound')}</p>
      <Button onClick={props.onBack} type="button" variant="secondary">
        {t('common.back')}
      </Button>
    </div>
  )
}
