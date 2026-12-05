import { MailCheck, RefreshCw, RotateCcw, Save } from 'lucide-react'
import { useState } from 'react'

import { DESKTOP_MEDIA_QUERY, useMediaQuery } from '~/hooks/use-media-query'
import { useI18n } from '~/i18n'
import type { HeaderAction } from '~/ui/layout/page-layout'
import { PageHeader } from '~/ui/layout/page-layout'
import { PageTabRow } from '~/ui/layout/page-tab-row'
import { TabList } from '~/ui/patterns/TabList'
import { SegmentedControl } from '~/ui/primitives/segmented-control'

import { templateDescriptors } from '../constants'
import type { TemplatePaneMode, TemplateType } from '../types/templates'
import { TemplateCodeEditor } from './TemplateCodeEditor'
import { TemplatePreview } from './TemplatePreview'
import { TemplatePropsPopover } from './TemplatePropsPopover'
import { useTemplatesRouteContext } from './templates-route-context'
import { TemplateSkeleton } from './TemplateSkeleton'
import { TemplateSplitView } from './TemplateSplitView'

export function TemplateDetailPane() {
  const ctx = useTemplatesRouteContext()
  const { t } = useI18n()
  const isDesktop = useMediaQuery(DESKTOP_MEDIA_QUERY)
  const [compactMode, setCompactMode] = useState<TemplatePaneMode>('code')

  const actions: HeaderAction[] = [
    {
      kind: 'button',
      icon: RefreshCw,
      label: t('common.refresh'),
      onClick: ctx.onRefresh,
      disabled: ctx.refreshing,
      iconOnly: true,
    },
    {
      kind: 'button',
      icon: MailCheck,
      label: t('templates.action.testSmtp'),
      onClick: ctx.onTestSmtp,
      disabled: ctx.testing,
      iconOnly: true,
    },
    {
      kind: 'button',
      icon: RotateCcw,
      label: t('templates.reset'),
      onClick: ctx.onReset,
      disabled: ctx.resetting,
      iconOnly: true,
    },
    {
      kind: 'custom',
      node: (
        <TemplatePropsPopover
          defaultProps={ctx.defaultProps}
          onChange={ctx.onChangeProps}
          value={ctx.propsValue}
        />
      ),
    },
    {
      kind: 'button',
      icon: Save,
      label: ctx.dirty ? t('common.save') : t('templates.saved'),
      onClick: ctx.onSave,
      disabled: ctx.saving || ctx.loading || !ctx.dirty,
    },
  ]

  return (
    <section className="flex h-full min-h-0 flex-col bg-surface-card">
      <PageHeader actions={actions} />
      <PageTabRow
        trailing={
          <>
            {ctx.dirty ? (
              <span className="inline-flex items-center gap-1.5 text-xs text-warning">
                <span
                  aria-hidden="true"
                  className="size-1.5 shrink-0 rounded-full bg-warning"
                />
                {t('templates.unsaved')}
              </span>
            ) : null}
            {isDesktop ? null : (
              <SegmentedControl<TemplatePaneMode>
                aria-label={t('templates.view.aria')}
                onValueChange={setCompactMode}
                options={[
                  { label: t('templates.view.code'), value: 'code' },
                  { label: t('templates.view.preview'), value: 'preview' },
                ]}
                value={compactMode}
              />
            )}
          </>
        }
      >
        <TabList<TemplateType>
          activeKey={ctx.type}
          ariaLabel={t('templates.switcher.aria')}
          items={templateDescriptors.map((entry) => ({
            key: entry.value,
            label: t(entry.labelKey),
          }))}
          onSelect={ctx.onSelect}
        />
      </PageTabRow>

      <div className="flex min-h-0 flex-1 overflow-hidden">
        {ctx.loading ? (
          <div className="min-h-0 flex-1">
            <TemplateSkeleton />
          </div>
        ) : isDesktop ? (
          <TemplateSplitView
            dirty={ctx.dirty}
            error={ctx.previewError}
            html={ctx.previewHtml}
            onChangeSource={ctx.onChangeSource}
            onSave={ctx.onSave}
            propsKeys={ctx.propsKeys}
            saving={ctx.saving}
            source={ctx.source}
          />
        ) : (
          <div className="min-h-0 flex-1">
            {compactMode === 'code' ? (
              <TemplateCodeEditor
                dirty={ctx.dirty}
                onChange={ctx.onChangeSource}
                onSave={ctx.onSave}
                propsKeys={ctx.propsKeys}
                saving={ctx.saving}
                value={ctx.source}
              />
            ) : (
              <TemplatePreview
                error={ctx.previewError}
                html={ctx.previewHtml}
              />
            )}
          </div>
        )}
      </div>
    </section>
  )
}
