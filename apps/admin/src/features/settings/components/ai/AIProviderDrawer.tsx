import { useQuery, useQueryClient } from '@tanstack/react-query'
import { ChevronDown, ExternalLink, Loader2, Settings } from 'lucide-react'
import { useCallback, useMemo, useState } from 'react'
import { toast } from 'sonner'

import { getModelList, getRegistryModels, testConfig } from '~/api/ai'
import { useI18n } from '~/i18n'
import { Drawer } from '~/ui/feedback/drawer'
import { Button } from '~/ui/primitives/button'
import { Combobox } from '~/ui/primitives/combobox'
import { Scroll } from '~/ui/primitives/scroll'
import { SelectField } from '~/ui/primitives/select'
import { FormSwitch } from '~/ui/primitives/switch'
import { TextInput } from '~/ui/primitives/text-field'

import {
  aiProviderPresets,
  findAIProviderPreset,
  interpolatePresetTemplate,
} from '../../config/aiProviderPresets'
import { aiProviderTypeOptions } from '../../constants'
import type {
  AIProviderConfig,
  AIProviderModel,
  AIProviderType,
} from '../../types/settings'
import {
  formatAIProviderLabel,
  getAIProviderKeyPlaceholder,
  getAIProviderModelPlaceholder,
  getAIProviderNamePlaceholder,
  getDefaultAIModel,
  getErrorMessage,
  matchRegistryModel,
  mergeModelOptions,
  resolvePiProviderId,
} from '../../utils/settings'
import { FieldShell } from '../SettingsPrimitives'
import { AIModelOption, openHighlightedModelPricing } from './AIModelOption'
import { LobeHubConnection } from './LobeHubConnection'

const BUILD_HASH =
  (typeof window !== 'undefined' && (window as any).version) || 'dev'
const REGISTRY_STALE_MS = 10 * 60 * 1000

export function AIProviderDrawer(props: {
  modelCacheKey: readonly unknown[]
  onChange: (patch: Partial<AIProviderConfig>) => void
  onClose: () => void
  provider: AIProviderConfig | null
  providerModels: AIProviderModel[]
}) {
  const { t } = useI18n()
  const queryClient = useQueryClient()
  const [fetching, setFetching] = useState(false)
  const [testing, setTesting] = useState(false)
  const [lobeHubConnected, setLobeHubConnected] = useState(false)
  const provider = props.provider
  const [snapshot, setSnapshot] = useState<AIProviderConfig | null>(provider)
  const [snapshotId, setSnapshotId] = useState(provider?.id ?? null)
  if ((provider?.id ?? null) !== snapshotId) {
    setSnapshotId(provider?.id ?? null)
    setSnapshot(provider)
  }

  const cancel = () => {
    if (snapshot) props.onChange(snapshot)
    props.onClose()
  }
  const decisionEnabled = provider?.type === 'typesafe'
  const textEnabled = provider?.capabilities?.text ?? true
  const matchedPreset = provider ? findAIProviderPreset(provider) : undefined
  const isGoogleVertex = provider?.type === 'google-vertex'
  const isLobeHub = provider?.type === 'lobehub'

  const showEndpoint = Boolean(provider) && !isLobeHub
  const piProviderId =
    provider && textEnabled ? resolvePiProviderId(provider) : null

  const registryQuery = useQuery({
    enabled: Boolean(provider) && piProviderId !== null,
    queryFn: () => getRegistryModels(piProviderId as string),
    queryKey: ['ai-registry-models', piProviderId, BUILD_HASH] as const,
    staleTime: REGISTRY_STALE_MS,
  })

  const registryModels = useMemo(
    () =>
      isGoogleVertex
        ? (registryQuery.data ?? []).map((model) => ({
            ...model,
            id: model.id.startsWith('google/')
              ? model.id
              : `google/${model.id}`,
          }))
        : (registryQuery.data ?? []),
    [isGoogleVertex, registryQuery.data],
  )
  const modelOptions = useMemo(
    () => mergeModelOptions(props.providerModels, registryModels),
    [props.providerModels, registryModels],
  )
  const modelsDisabled = isLobeHub
    ? !lobeHubConnected
    : !decisionEnabled && piProviderId === null && modelOptions.length === 0
  const modelMatch = useMemo(
    () =>
      provider
        ? matchRegistryModel(registryModels, provider.defaultModel)
        : undefined,
    [registryModels, provider],
  )
  const showCustomTokenFields = Boolean(
    provider &&
    !decisionEnabled &&
    !isLobeHub &&
    provider.defaultModel.trim() &&
    !modelMatch,
  )

  const refreshModels = async () => {
    if (!provider) return
    setFetching(true)
    try {
      const response = await getModelList({
        apiKey: provider.apiKey || undefined,
        endpoint: provider.endpoint || undefined,
        modelListUrl: provider.modelListUrl || undefined,
        providerId: provider.id,
        type: provider.type,
      })
      const fetchedModels = response.models ?? []
      queryClient.setQueryData<Record<string, AIProviderModel[]>>(
        props.modelCacheKey,
        (current) => ({ ...current, [provider.id]: fetchedModels }),
      )
      if (response.error)
        toast.warning(
          t('settings.ai.toast.modelListError', { message: response.error }),
        )
      else if (fetchedModels.length === 0)
        toast.info(t('settings.ai.toast.modelListEmpty'))
      else
        toast.success(
          t('settings.ai.toast.modelListUpdated', {
            count: fetchedModels.length,
          }),
        )
    } catch (error) {
      toast.error(
        getErrorMessage(error, t('settings.ai.error.fetchModelsFailed')),
      )
    } finally {
      setFetching(false)
    }
  }

  const testProvider = async () => {
    if (!provider) return
    if (!provider.defaultModel.trim()) {
      toast.warning(t('settings.ai.toast.needDefaultModel'))
      return
    }
    setTesting(true)
    try {
      await testConfig({
        apiKey: provider.apiKey || undefined,
        appendV1: provider.appendV1,
        endpoint: provider.endpoint || undefined,
        model: provider.defaultModel,
        providerId: provider.id,
        type: provider.type,
      })
      toast.success(t('settings.ai.toast.testSuccess'))
    } catch (error) {
      toast.error(getErrorMessage(error, t('settings.ai.error.testFailed')))
    } finally {
      setTesting(false)
    }
  }

  return (
    <Drawer
      footer={
        provider ? (
          <>
            {textEnabled || decisionEnabled ? (
              <>
                <Button
                  disabled={fetching || (isLobeHub && !lobeHubConnected)}
                  onClick={() => void refreshModels()}
                  type="button"
                  variant="subtle"
                >
                  {fetching ? (
                    <Loader2
                      aria-hidden="true"
                      className="size-4 animate-spin"
                    />
                  ) : null}
                  {t('settings.ai.action.fetchModels')}
                </Button>
                <Button
                  disabled={testing || (isLobeHub && !lobeHubConnected)}
                  onClick={() => void testProvider()}
                  type="button"
                  variant="subtle"
                >
                  {testing ? (
                    <Loader2
                      aria-hidden="true"
                      className="size-4 animate-spin"
                    />
                  ) : null}
                  {t('settings.ai.action.testConnection')}
                </Button>
              </>
            ) : null}
            <Button onClick={cancel} type="button" variant="subtle">
              {t('common.cancel')}
            </Button>
            <Button onClick={props.onClose} type="button">
              {t('common.done')}
            </Button>
          </>
        ) : null
      }
      icon={Settings}
      onClose={props.onClose}
      open={Boolean(provider)}
      title={provider ? formatAIProviderLabel(provider) : ''}
      widthClassName="w-[min(90vw,32rem)]"
    >
      {provider ? (
        <div className="space-y-5 overflow-y-auto p-4">
          <FormSwitch
            checked={provider.enabled}
            label={t('settings.oauth.switch.enabled')}
            onCheckedChange={(enabled) => props.onChange({ enabled })}
          />
          {!isLobeHub ? (
            <div className="space-y-3 rounded-xl border border-neutral-200 p-3 dark:border-neutral-800">
              {decisionEnabled ? (
                <p className="text-sm text-fg">
                  {t('settings.ai.capability.decision')}
                </p>
              ) : (
                <>
                  <div className="text-sm font-medium text-fg">
                    {t('settings.ai.field.capabilities')}
                  </div>
                  <FormSwitch
                    checked={provider.capabilities?.text ?? true}
                    label={t('settings.ai.capability.text')}
                    onCheckedChange={(text) =>
                      props.onChange({
                        capabilities: {
                          text,
                          image: provider.capabilities?.image ?? false,
                          speech: provider.capabilities?.speech ?? false,
                        },
                      })
                    }
                  />
                  <FormSwitch
                    checked={provider.capabilities?.image ?? false}
                    label={t('settings.ai.capability.image')}
                    onCheckedChange={(image) =>
                      props.onChange({
                        capabilities: {
                          text: provider.capabilities?.text ?? true,
                          image,
                          speech: provider.capabilities?.speech ?? false,
                        },
                      })
                    }
                  />
                  <FormSwitch
                    checked={provider.capabilities?.speech ?? false}
                    label={t('settings.ai.capability.speech')}
                    onCheckedChange={(speech) =>
                      props.onChange({
                        capabilities: {
                          text: provider.capabilities?.text ?? true,
                          image: provider.capabilities?.image ?? false,
                          speech,
                        },
                      })
                    }
                  />
                </>
              )}
            </div>
          ) : null}
          <FieldShell label={t('settings.ai.field.providerType')}>
            <SelectField<AIProviderType>
              aria-label={t('settings.ai.field.providerType')}
              onValueChange={(type) =>
                props.onChange({
                  defaultModel: getDefaultAIModel(type),
                  type,
                  capabilities: {
                    text: type !== 'typesafe',
                    decision: type === 'typesafe',
                    image: false,
                    speech: false,
                  },
                  ...(type === 'typesafe'
                    ? { endpoint: 'https://api.typesafe.ai/v1' }
                    : {}),
                  ...(type === 'lobehub'
                    ? {
                        apiKey: '',
                        endpoint: '',
                        modelListUrl: '',
                        voiceListUrl: '',
                        appendV1: false,
                      }
                    : {}),
                })
              }
              options={aiProviderTypeOptions.map((option) => ({
                label: t(option.labelKey),
                value: option.value,
              }))}
              value={provider.type}
            />
          </FieldShell>
          <TextInput
            label={t('settings.ai.field.displayName')}
            onChange={(name) => props.onChange({ name })}
            placeholder={getAIProviderNamePlaceholder(t, provider.type)}
            value={provider.name}
          />
          {isLobeHub ? (
            <LobeHubConnection
              key={provider.id}
              onConnected={refreshModels}
              onDisconnected={() => {
                queryClient.setQueryData<Record<string, AIProviderModel[]>>(
                  props.modelCacheKey,
                  (current) => ({ ...current, [provider.id]: [] }),
                )
                void queryClient.invalidateQueries({
                  queryKey: props.modelCacheKey,
                })
              }}
              onStatusChange={setLobeHubConnected}
            />
          ) : (
            <TextInput
              label={t('settings.ai.field.apiKey')}
              onChange={(apiKey) => props.onChange({ apiKey })}
              placeholder={getAIProviderKeyPlaceholder(provider.type)}
              type="password"
              value={provider.apiKey}
            />
          )}
          {matchedPreset?.apiKeyUrl || matchedPreset?.websiteUrl ? (
            <div className="flex flex-wrap gap-x-3 gap-y-1 text-xs">
              {matchedPreset.apiKeyUrl ? (
                <a
                  className="inline-flex items-center gap-1 text-accent hover:underline"
                  href={matchedPreset.apiKeyUrl}
                  rel="noreferrer"
                  target="_blank"
                >
                  {t('settings.ai.preset.getApiKey')}
                  <ExternalLink aria-hidden="true" className="size-3" />
                </a>
              ) : null}
              {matchedPreset.websiteUrl ? (
                <a
                  className="inline-flex items-center gap-1 text-fg-muted hover:text-fg hover:underline"
                  href={matchedPreset.websiteUrl}
                  rel="noreferrer"
                  target="_blank"
                >
                  {t('settings.ai.preset.website')}
                  <ExternalLink aria-hidden="true" className="size-3" />
                </a>
              ) : null}
            </div>
          ) : null}
          {isGoogleVertex ? (
            <TextInput
              label={t('settings.ai.field.projectId')}
              onChange={(projectId) => {
                const preset = aiProviderPresets.find(
                  (item) => item.id === 'googleVertex',
                )
                props.onChange({
                  projectId,
                  endpoint:
                    interpolatePresetTemplate(preset?.endpoint, {
                      projectId,
                    }) ?? provider.endpoint,
                })
              }}
              placeholder={t('settings.ai.preset.modal.projectIdPlaceholder')}
              spellCheck={false}
              value={provider.projectId ?? ''}
            />
          ) : null}
          {showEndpoint ? (
            <TextInput
              label={t('settings.ai.field.endpoint')}
              onChange={(endpoint) => props.onChange({ endpoint })}
              placeholder={
                provider.type === 'openai-compatible' || isGoogleVertex
                  ? t('settings.ai.placeholder.endpointCompatible')
                  : t('settings.ai.placeholder.endpointDefault')
              }
              value={provider.endpoint ?? ''}
            />
          ) : null}
          {textEnabled &&
          provider.type !== 'anthropic' &&
          !isGoogleVertex &&
          !isLobeHub ? (
            <>
              <TextInput
                label={t('settings.ai.field.modelListUrl')}
                onChange={(modelListUrl) => props.onChange({ modelListUrl })}
                placeholder={t('settings.ai.placeholder.modelListUrl')}
                value={provider.modelListUrl ?? ''}
              />
              <FormSwitch
                checked={provider.appendV1 ?? true}
                label={t('settings.ai.field.appendV1')}
                onCheckedChange={(appendV1) => props.onChange({ appendV1 })}
              />
            </>
          ) : null}
          {provider.capabilities?.speech && !isGoogleVertex && !isLobeHub ? (
            <TextInput
              label={t('settings.ai.field.voiceListUrl')}
              onChange={(voiceListUrl) => props.onChange({ voiceListUrl })}
              placeholder={t('settings.ai.placeholder.voiceListUrl')}
              value={provider.voiceListUrl ?? ''}
            />
          ) : null}
          {textEnabled || decisionEnabled ? (
            <>
              <FieldShell label={t('settings.ai.field.defaultModel')}>
                <ModelCombobox
                  disabled={modelsDisabled}
                  loading={registryQuery.isFetching}
                  models={modelOptions}
                  onChange={(defaultModel) => props.onChange({ defaultModel })}
                  placeholder={getAIProviderModelPlaceholder(t, provider.type)}
                  value={provider.defaultModel}
                />
              </FieldShell>
              {showCustomTokenFields ? (
                <>
                  <TextInput
                    inputMode="numeric"
                    label={t('settings.ai.field.contextWindow')}
                    onChange={(value) =>
                      props.onChange({
                        contextWindow: value.trim() ? Number(value) : undefined,
                      })
                    }
                    type="number"
                    value={
                      provider.contextWindow == null
                        ? ''
                        : String(provider.contextWindow)
                    }
                  />
                  <TextInput
                    inputMode="numeric"
                    label={t('settings.ai.field.maxTokens')}
                    onChange={(value) =>
                      props.onChange({
                        maxTokens: value.trim() ? Number(value) : undefined,
                      })
                    }
                    type="number"
                    value={
                      provider.maxTokens == null
                        ? ''
                        : String(provider.maxTokens)
                    }
                  />
                </>
              ) : null}
            </>
          ) : null}
        </div>
      ) : null}
    </Drawer>
  )
}

function ModelCombobox(props: {
  disabled?: boolean
  loading?: boolean
  models: AIProviderModel[]
  onChange: (value: string) => void
  placeholder?: string
  value: string
}) {
  const { t } = useI18n()
  const [pricingModelId, setPricingModelId] = useState<string | null>(null)
  const modelIds = useMemo(
    () => props.models.map((model) => model.id),
    [props.models],
  )
  const modelById = useMemo(
    () => new Map(props.models.map((model) => [model.id, model])),
    [props.models],
  )
  const filterModel = useCallback(
    (itemValue: unknown, query: string) => {
      if (typeof itemValue !== 'string') return false
      const normalizedQuery = query.trim().toLocaleLowerCase()
      const model = modelById.get(itemValue)
      return [itemValue, model?.name].some((value) =>
        value?.toLocaleLowerCase().includes(normalizedQuery),
      )
    },
    [modelById],
  )

  return (
    <Combobox
      autoComplete="list"
      disabled={props.disabled}
      filter={filterModel}
      inputValue={props.value}
      items={modelIds}
      onInputValueChange={(next) => {
        setPricingModelId(null)
        props.onChange(next)
      }}
      onItemHighlighted={(value) =>
        setPricingModelId((current) => (current === value ? current : null))
      }
      onOpenChange={(open, details) => {
        if (!open) {
          if (details.reason === 'escape-key' && pricingModelId)
            details.cancel()
          setPricingModelId(null)
        }
      }}
      onValueChange={(next) => {
        if (typeof next === 'string') props.onChange(next)
      }}
    >
      <Combobox.Control>
        <Combobox.Input
          aria-description={
            props.models.some((model) => model.pricing)
              ? t('settings.ai.pricing.keyboardHint')
              : undefined
          }
          onKeyDown={openHighlightedModelPricing}
          placeholder={props.placeholder}
        />
        <Combobox.Trigger aria-label="Open model list">
          {props.loading ? (
            <Loader2 aria-hidden="true" className="size-4 animate-spin" />
          ) : (
            <ChevronDown aria-hidden="true" className="size-4" />
          )}
        </Combobox.Trigger>
      </Combobox.Control>
      <Combobox.Content>
        <Combobox.Empty />
        <Scroll
          className="max-h-72"
          innerClassName="p-1"
          viewportClassName="max-h-72"
        >
          <Combobox.List>
            {(id: string) => {
              const model = modelById.get(id)
              return (
                <AIModelOption
                  id={id}
                  key={id}
                  model={model}
                  open={pricingModelId === id}
                  onOpenChange={(open) => setPricingModelId(open ? id : null)}
                />
              )
            }}
          </Combobox.List>
        </Scroll>
      </Combobox.Content>
    </Combobox>
  )
}
