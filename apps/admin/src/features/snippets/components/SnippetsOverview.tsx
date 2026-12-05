import { Plus } from 'lucide-react'
import type { ReactNode } from 'react'
import { useMemo } from 'react'

import { useI18n } from '~/i18n'
import type { SnippetModel } from '~/models/snippet'
import { SnippetType } from '~/models/snippet'
import { Button } from '~/ui/primitives/button'
import { Scroll } from '~/ui/primitives/scroll'
import { cn } from '~/utils/cn'

import type { SnippetOverviewBucket } from '../utils/snippet-overview'
import {
  buildSnippetOverview,
  SNIPPET_ROOT_BUCKET,
} from '../utils/snippet-overview'
import { getSnippetTypeIcon } from '../utils/snippet-type-icon'
import type { SnippetTreeNode } from './SnippetList'

interface SnippetsOverviewProps {
  onCreate: () => void
  onSelect: (snippet: SnippetModel) => void
  snippets: SnippetModel[]
  treeNodes: SnippetTreeNode[]
}

export function SnippetsOverview(props: SnippetsOverviewProps) {
  const { format, t } = useI18n()
  const overview = useMemo(
    () => buildSnippetOverview(props.snippets, props.treeNodes),
    [props.snippets, props.treeNodes],
  )

  if (overview.total === 0) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-3 px-4 text-center">
        <p className="text-sm text-fg-subtle">{t('snippets.empty')}</p>
        <Button onClick={props.onCreate} type="button" variant="secondary">
          <Plus aria-hidden="true" className="size-4" />
          {t('snippets.action.createSnippet')}
        </Button>
      </div>
    )
  }

  const stats = [
    {
      key: 'total',
      label: t('snippets.overview.total'),
      value: overview.total,
    },
    {
      key: 'folders',
      label: t('snippets.overview.folders'),
      value: overview.folders,
    },
    {
      key: 'functions',
      label: t('snippets.overview.functions'),
      value: overview.functions,
    },
    {
      key: 'private',
      label: t('snippets.overview.private'),
      value: overview.privateCount,
    },
    {
      key: 'disabled',
      label: t('snippets.overview.disabled'),
      value: overview.disabled,
    },
  ]

  return (
    <Scroll
      className="h-full"
      innerClassName="mx-auto max-w-2xl space-y-8 px-6 py-8"
    >
      <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-md border border-border bg-border sm:grid-cols-5">
        {stats.map((stat) => (
          <div className="bg-surface-card px-3 py-2.5" key={stat.key}>
            <dt className="text-xs text-fg-subtle">{stat.label}</dt>
            <dd className="mt-1 text-lg font-semibold tabular-nums text-fg">
              {format.number(stat.value)}
            </dd>
          </div>
        ))}
      </dl>

      <div className="grid gap-8 sm:grid-cols-2">
        <OverviewSection title={t('snippets.overview.byType')}>
          <BucketList
            buckets={overview.byType}
            renderLabel={(key) => {
              const { color, Icon } = getSnippetTypeIcon(key as SnippetType)
              return (
                <>
                  <Icon
                    aria-hidden="true"
                    className={cn('size-3.5 shrink-0', color)}
                  />
                  <span className="truncate uppercase">{key}</span>
                </>
              )
            }}
            total={overview.total}
          />
        </OverviewSection>
        <OverviewSection title={t('snippets.overview.byFolder')}>
          <BucketList
            buckets={overview.byFolder}
            renderLabel={(key) => (
              <span className="truncate font-mono">
                {key === SNIPPET_ROOT_BUCKET ? t('snippets.list.root') : key}
              </span>
            )}
            total={overview.total}
          />
        </OverviewSection>
      </div>

      {overview.recent.length > 0 ? (
        <OverviewSection title={t('snippets.overview.recent')}>
          <ul className="divide-y divide-border overflow-hidden rounded-md border border-border">
            {overview.recent.map((snippet) => {
              const { color, Icon } = getSnippetTypeIcon(snippet.type)
              return (
                <li key={snippet.id}>
                  <button
                    className="flex h-9 w-full items-center gap-2 bg-surface-card px-3 text-left text-sm transition-colors hover:bg-surface-inset"
                    onClick={() => props.onSelect(snippet)}
                    type="button"
                  >
                    <Icon
                      aria-hidden="true"
                      className={cn('size-3.5 shrink-0', color)}
                    />
                    <span className="min-w-0 flex-1 truncate font-mono text-xs text-fg">
                      {snippet.path}
                    </span>
                    <span className="shrink-0 text-xs tabular-nums text-fg-subtle">
                      {format.relativeTime(snippet.updatedAt)}
                    </span>
                  </button>
                </li>
              )
            })}
          </ul>
        </OverviewSection>
      ) : null}
    </Scroll>
  )
}

function OverviewSection(props: { children: ReactNode; title: string }) {
  return (
    <section>
      <h3 className="mb-2 text-xs font-medium text-fg-subtle">{props.title}</h3>
      {props.children}
    </section>
  )
}

function BucketList(props: {
  buckets: SnippetOverviewBucket[]
  renderLabel: (key: string) => ReactNode
  total: number
}) {
  return (
    <ul className="space-y-2">
      {props.buckets.map((bucket) => (
        <li className="space-y-1" key={bucket.key}>
          <div className="flex items-center gap-2 text-xs text-fg-muted">
            <span className="flex min-w-0 flex-1 items-center gap-1.5">
              {props.renderLabel(bucket.key)}
            </span>
            <span className="shrink-0 tabular-nums">{bucket.count}</span>
          </div>
          <div className="h-1 overflow-hidden rounded-full bg-surface-inset">
            <div
              className="h-full rounded-full bg-accent"
              style={{
                width: `${(bucket.count / Math.max(props.total, 1)) * 100}%`,
              }}
            />
          </div>
        </li>
      ))}
    </ul>
  )
}
