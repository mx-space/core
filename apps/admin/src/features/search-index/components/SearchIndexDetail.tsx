import { ExternalLink, Loader2, RotateCcw } from 'lucide-react'

import type { SearchDocumentAdminRow } from '~/api/search-index'
import { useI18n } from '~/i18n'
import { DetailHeader } from '~/ui/layout/detail-header'
import { Button, ButtonLink } from '~/ui/primitives/button'
import { Scroll } from '~/ui/primitives/scroll'

import {
  buildEditUrl,
  formatDateTime,
  formatRelativeDate,
} from '../utils/format'
import { Code } from './Code'
import { Field } from './Field'
import { RefTypeBadge } from './RefTypeBadge'
import { SmallBadge } from './SmallBadge'

export function SearchIndexDetail(props: {
  onBack: () => void
  onRebuild: () => void
  rebuilding: boolean
  row: SearchDocumentAdminRow
}) {
  const { t } = useI18n()
  const row = props.row
  const editUrl = buildEditUrl(row.refType, row.refId)

  return (
    <div className="flex h-full min-h-0 flex-col">
      <DetailHeader
        actions={
          <>
            {editUrl ? (
              <ButtonLink
                aria-label={t('searchIndex.action.viewSource')}
                iconOnly
                title={t('searchIndex.action.viewSource')}
                to={editUrl}
                variant="ghost"
              >
                <ExternalLink aria-hidden="true" className="size-4" />
              </ButtonLink>
            ) : null}
            <Button
              disabled={props.rebuilding}
              onClick={props.onRebuild}
              type="button"
              variant="secondary"
            >
              {props.rebuilding ? (
                <Loader2 aria-hidden="true" className="size-4 animate-spin" />
              ) : (
                <RotateCcw aria-hidden="true" className="size-4" />
              )}
              {t('searchIndex.action.rebuild')}
            </Button>
          </>
        }
        onBack={props.onBack}
        title={
          <>
            <RefTypeBadge refType={row.refType} />
            <span className="truncate">
              {row.title || (
                <span className="text-fg-subtle">
                  {t('searchIndex.row.untitled')}
                </span>
              )}
            </span>
          </>
        }
      />

      <Scroll className="flex-1" innerClassName="px-5 py-4">
        <div className="grid grid-cols-1 gap-x-6 gap-y-4 text-sm sm:grid-cols-2">
          <Field label="refId">
            <Code>{row.refId}</Code>
          </Field>
          <Field label={t('searchIndex.detail.field.lang')}>
            {row.lang ? (
              <SmallBadge>{row.lang}</SmallBadge>
            ) : (
              t('searchIndex.detail.langDefault')
            )}
          </Field>
          <Field label={t('searchIndex.detail.field.sourceHash')}>
            <Code title={row.sourceHash}>{row.sourceHash || '-'}</Code>
          </Field>
          <Field label={t('searchIndex.detail.field.publishState')}>
            <div className="flex flex-wrap items-center gap-1.5">
              {row.isPublished ? (
                <SmallBadge tone="success">
                  {t('searchIndex.detail.published')}
                </SmallBadge>
              ) : (
                <SmallBadge tone="warning">
                  {t('searchIndex.detail.unpublished')}
                </SmallBadge>
              )}
              {row.hasPassword ? (
                <SmallBadge>
                  {t('searchIndex.detail.passwordProtected')}
                </SmallBadge>
              ) : null}
            </div>
          </Field>
          <Field label={t('searchIndex.detail.field.titleLength')}>
            <span className="tabular-nums">{row.titleLength}</span>
          </Field>
          <Field label={t('searchIndex.detail.field.bodyLength')}>
            <span className="tabular-nums">{row.bodyLength}</span>
          </Field>
          <Field label={t('searchIndex.detail.field.modifiedAt')}>
            {formatRelativeDate(row.modifiedAt, t)}
          </Field>
          <Field label={t('searchIndex.detail.field.createdAt')}>
            {formatRelativeDate(row.createdAt, t)}
          </Field>
          {row.publicAt ? (
            <Field label={t('searchIndex.detail.field.publicAt')}>
              {formatDateTime(row.publicAt)}
            </Field>
          ) : null}
        </div>
      </Scroll>
    </div>
  )
}
