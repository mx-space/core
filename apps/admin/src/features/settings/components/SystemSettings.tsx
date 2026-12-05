import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Loader2, Mail } from 'lucide-react'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { toast } from 'sonner'

import { sendTestEmail } from '~/api/health'
import type { ConfigFormGroup, ConfigFormSchema } from '~/api/options'
import { getAllOptions, patchOption } from '~/api/options'
import { presentEnableBackupEncryption } from '~/features/backup/components/BackupKeyModals'
import { useUnsavedGuard } from '~/hooks/use-unsaved-guard'
import { useI18n } from '~/i18n'
import { messages } from '~/i18n/resources'
import type { TranslationKey } from '~/i18n/types'
import { adminQueryKeys } from '~/query/keys'
import { Button } from '~/ui/primitives/button'

import {
  BROWSER_RUN_TOKEN_TEMPLATE_URL,
  EMAIL_SENDING_TOKEN_TEMPLATE_URL,
  settingsQueryKey,
} from '../constants'
import type { MembershipConfigValue } from '../utils/membership'
import { groupDirtyKeys, restoreKeys } from '../utils/settings-dirty'
import {
  cloneJson,
  getErrorMessage,
  normalizeAIConfig,
  setPathImmutable,
} from '../utils/settings'
import { AIConfigEditor } from './ai/AIConfigEditor'
import { ConfigSectionFields } from './config/ConfigSectionFields'
import { MembershipConfigEditor } from './membership/MembershipConfigEditor'
import { presentTestAiReview } from './modals/TestAiReviewModal'
import { SeoConfigEditor } from './seo/SeoConfigEditor'
import { useSettingsActionBarSetter } from './SettingsActionBar'
import { SettingsSection, SettingsSkeleton } from './SettingsPrimitives'

export function SystemSettings(props: {
  activeGroup: ConfigFormGroup
  schema?: ConfigFormSchema
}) {
  const { locale, t } = useI18n()
  const queryClient = useQueryClient()
  const setDirtyAction = useSettingsActionBarSetter()
  const [configs, setConfigs] = useState<Record<string, unknown>>({})
  const [origin, setOrigin] = useState<Record<string, unknown>>({})

  const optionsQuery = useQuery({
    enabled: Boolean(props.schema),
    queryFn: () => getAllOptions(props.schema),
    queryKey: adminQueryKeys.settings.options(),
  })

  useEffect(() => {
    if (!optionsQuery.data) return
    setConfigs(cloneJson(optionsQuery.data))
    setOrigin(cloneJson(optionsQuery.data))
  }, [optionsQuery.data])

  const groupKeys = useMemo(
    () => props.activeGroup.sections.map((section) => section.key),
    [props.activeGroup.sections],
  )
  const dirtySections = useMemo(
    () => groupDirtyKeys(origin, configs, groupKeys),
    [configs, groupKeys, origin],
  )

  const saveAllMutation = useMutation({
    mutationFn: () =>
      Promise.all(
        dirtySections.map((sectionKey) =>
          patchOption(sectionKey, configs[sectionKey] ?? {}),
        ),
      ),
    onError: (error: unknown) =>
      toast.error(
        getErrorMessage(error, t('settings.common.error.savedFailed')),
      ),
    onSuccess: async () => {
      toast.success(
        t('settings.common.savedAll', { count: dirtySections.length }),
      )
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: settingsQueryKey }),
        queryClient.invalidateQueries({
          queryKey: adminQueryKeys.ai.imageGenerationOptions(),
        }),
        queryClient.invalidateQueries({
          queryKey: adminQueryKeys.ai.ttsOptions(),
        }),
        queryClient.invalidateQueries({
          queryKey: adminQueryKeys.ai.ttsVoicesRoot,
        }),
      ])
    },
  })

  const testEmailMutation = useMutation({
    mutationFn: sendTestEmail,
    onError: (error: unknown) =>
      toast.error(
        getErrorMessage(error, t('settings.common.error.sendTestEmailFailed')),
      ),
    onSuccess: (result) => {
      if (result.message)
        toast.error(
          t('settings.system.section.testEmailFailed', {
            message: result.message,
          }),
        )
      else toast.success(t('settings.system.section.testEmailSent'))
    },
  })

  const updateValue = (path: string, value: unknown) => {
    if (path === 'backupOptions.encryptionEnabled' && value === true) {
      void (async () => {
        const publicKey = await presentEnableBackupEncryption()
        if (!publicKey) return
        setConfigs((current) =>
          setPathImmutable(
            setPathImmutable(
              current,
              'backupOptions.encryptionPublicKey',
              publicKey,
            ),
            path,
            true,
          ),
        )
      })()
      return
    }
    setConfigs((current) => setPathImmutable(current, path, value))
  }

  const handleFieldAction = useCallback(
    (actionId: string) => {
      if (actionId === 'test-ai-review') void presentTestAiReview()
      else if (actionId === 'create-browser-run-token')
        window.open(BROWSER_RUN_TOKEN_TEMPLATE_URL, '_blank', 'noopener')
      else if (actionId === 'create-email-sending-token')
        window.open(EMAIL_SENDING_TOKEN_TEMPLATE_URL, '_blank', 'noopener')
      else
        toast.warning(
          t('settings.common.section.unknownAction', { action: actionId }),
        )
    },
    [t],
  )

  const discardChanges = useCallback(() => {
    setConfigs((current) => restoreKeys(current, origin, groupKeys))
  }, [groupKeys, origin])

  const hasDirty = dirtySections.length > 0
  const dirtyCount = dirtySections.length
  const saving = saveAllMutation.isPending
  const saveMutate = saveAllMutation.mutate

  useUnsavedGuard(hasDirty, {
    onDiscard: discardChanges,
    onSave: async () => {
      await saveAllMutation.mutateAsync()
      return true
    },
  })

  useEffect(() => {
    if (!hasDirty) {
      setDirtyAction(null)
      return
    }
    setDirtyAction({
      count: dirtyCount,
      onDiscard: discardChanges,
      onSaveAll: () => saveMutate(),
      saving,
    })
    return () => setDirtyAction(null)
  }, [hasDirty, dirtyCount, saving, saveMutate, discardChanges, setDirtyAction])

  if (optionsQuery.isLoading) return <SettingsSkeleton />

  const visibleSections = props.activeGroup.sections.filter(
    (section) => !section.hidden,
  )
  const soloSection = visibleSections.length === 1

  return (
    <div className="space-y-10">
      {visibleSections.map((section) => {
        const titleKey =
          `settings.schema.${section.key}.title` as TranslationKey
        const descriptionKey =
          `settings.schema.${section.key}.description` as TranslationKey
        return (
          <SettingsSection
            actions={
              section.key === 'mailOptions' ? (
                <Button
                  disabled={testEmailMutation.isPending}
                  onClick={() => testEmailMutation.mutate()}
                  type="button"
                  variant="subtle"
                >
                  {testEmailMutation.isPending ? (
                    <Loader2
                      aria-hidden="true"
                      className="size-4 animate-spin"
                    />
                  ) : (
                    <Mail aria-hidden="true" className="size-4" />
                  )}
                  {t('settings.system.section.sendTestEmail')}
                </Button>
              ) : null
            }
            description={
              soloSection
                ? undefined
                : Object.hasOwn(messages[locale], descriptionKey)
                  ? t(descriptionKey)
                  : section.description
            }
            dirty={dirtySections.includes(section.key)}
            key={section.key}
            title={
              soloSection
                ? undefined
                : Object.hasOwn(messages[locale], titleKey)
                  ? t(titleKey)
                  : section.title
            }
          >
            {section.key === 'ai' ? (
              <AIConfigEditor
                modelCacheKey={adminQueryKeys.settings.aiModels()}
                onChange={(value) => updateValue(section.key, value)}
                value={normalizeAIConfig(configs[section.key])}
              />
            ) : section.key === 'seo' ? (
              <SeoConfigEditor
                fields={section.fields}
                formData={configs}
                onAction={handleFieldAction}
                prefix={section.key}
                updateValue={updateValue}
              />
            ) : section.key === 'membership' ? (
              <MembershipConfigEditor
                fields={section.fields}
                onChange={(value) => updateValue(section.key, value)}
                value={(configs[section.key] ?? {}) as MembershipConfigValue}
              />
            ) : (
              <ConfigSectionFields
                fields={section.fields}
                formData={configs}
                onAction={handleFieldAction}
                prefix={section.key}
                updateValue={updateValue}
              />
            )}
          </SettingsSection>
        )
      })}
    </div>
  )
}
