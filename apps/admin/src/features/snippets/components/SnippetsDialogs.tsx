import { toast } from 'sonner'

import { getDependencyInstallUrl } from '~/api/dependencies'
import { useI18n } from '~/i18n'
import type { SnippetModel } from '~/models/snippet'
import { SnippetType } from '~/models/snippet'

import { CompiledCodeModal } from './CompiledCodeModal'
import { FunctionLogsDrawer } from './FunctionLogsDrawer'
import { ImportSnippetModal } from './ImportSnippetModal'
import { InstallDependencyModal } from './InstallDependencyModal'
import { presentTerminalOutput } from './terminal-output-modal'
import { UpdateDependenciesModal } from './UpdateDependenciesModal'

interface SnippetsDialogsProps {
  compiledTarget: SnippetModel | null
  dependenciesOpen: boolean
  importOpen: boolean
  installInitialPackages: string
  installOpen: boolean
  logsTarget: SnippetModel | null
  onCloseCompiled: () => void
  onCloseDependencies: () => void
  onCloseImport: () => void
  onCloseInstall: () => void
  onCloseLogs: () => void
  onImported: (packages: string[]) => void
}

export function SnippetsDialogs(props: SnippetsDialogsProps) {
  const { t } = useI18n()
  return (
    <>
      <ImportSnippetModal
        onClose={props.onCloseImport}
        onImported={props.onImported}
        open={props.importOpen}
      />
      <InstallDependencyModal
        initialPackages={props.installInitialPackages}
        onClose={props.onCloseInstall}
        onInstall={(packages) => {
          presentTerminalOutput({
            onFinish: () => toast.success(t('snippets.toast.installComplete')),
            title: t('snippets.dialog.install.title'),
            url: getDependencyInstallUrl(packages),
          })
        }}
        open={props.installOpen}
      />
      <UpdateDependenciesModal
        onClose={props.onCloseDependencies}
        onInstall={(packageName, onFinish) => {
          presentTerminalOutput({
            onFinish: () => {
              toast.success(t('snippets.toast.updateComplete'))
              onFinish?.()
            },
            title: t('snippets.dialog.updateTitle', { name: packageName }),
            url: getDependencyInstallUrl(packageName),
          })
        }}
        open={props.dependenciesOpen}
      />
      <CompiledCodeModal
        onClose={props.onCloseCompiled}
        open={props.compiledTarget !== null}
        snippet={
          props.compiledTarget?.type === SnippetType.Function
            ? props.compiledTarget
            : null
        }
      />
      <FunctionLogsDrawer
        onClose={props.onCloseLogs}
        open={props.logsTarget !== null}
        snippet={
          props.logsTarget?.type === SnippetType.Function
            ? props.logsTarget
            : null
        }
      />
    </>
  )
}
