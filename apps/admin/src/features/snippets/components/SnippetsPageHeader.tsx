import {
  FolderPlus,
  Import,
  MoreHorizontal,
  PackagePlus,
  Plus,
  RefreshCw,
} from 'lucide-react'

import { useI18n } from '~/i18n'
import type { HeaderAction } from '~/ui/layout/page-layout'
import { PageHeader } from '~/ui/layout/page-layout'
import { DropdownMenu } from '~/ui/overlay/dropdown-menu'
import { Button } from '~/ui/primitives/button'

interface SnippetsPageHeaderProps {
  count?: number
  onCreate: () => void
  onCreateFolder: () => void
  onImport: () => void
  onRefresh: () => void
  onUpdateDependencies: () => void
  refreshing: boolean
}

export function SnippetsPageHeader(props: SnippetsPageHeaderProps) {
  const { t } = useI18n()

  const actions: HeaderAction[] = [
    {
      disabled: props.refreshing,
      icon: RefreshCw,
      iconOnly: true,
      kind: 'button',
      label: t('snippets.action.refresh'),
      onClick: props.onRefresh,
    },
    {
      kind: 'custom',
      node: (
        <DropdownMenu>
          <DropdownMenu.Trigger
            render={
              <Button
                aria-label={t('common.moreActions')}
                iconOnly
                title={t('common.moreActions')}
                type="button"
                variant="secondary"
              />
            }
          >
            <MoreHorizontal aria-hidden="true" className="size-3.5" />
          </DropdownMenu.Trigger>
          <DropdownMenu.Content align="end">
            <DropdownMenu.Item onClick={props.onCreateFolder}>
              <FolderPlus aria-hidden="true" className="size-4" />
              {t('snippets.list.newFolder')}
            </DropdownMenu.Item>
            <DropdownMenu.Separator />
            <DropdownMenu.Item onClick={props.onImport}>
              <Import aria-hidden="true" className="size-4" />
              {t('snippets.action.importPackage')}
            </DropdownMenu.Item>
            <DropdownMenu.Item onClick={props.onUpdateDependencies}>
              <PackagePlus aria-hidden="true" className="size-4" />
              {t('snippets.action.updateDeps')}
            </DropdownMenu.Item>
          </DropdownMenu.Content>
        </DropdownMenu>
      ),
    },
    {
      icon: Plus,
      kind: 'button',
      label: t('snippets.action.createSnippet'),
      onClick: props.onCreate,
      primary: true,
    },
  ]

  return <PageHeader actions={actions} count={props.count} />
}
