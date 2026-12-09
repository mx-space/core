import type { Api, Model } from '@earendil-works/pi-ai'
import { listDecisionModels, requestDecision } from '@mx-space/ai/decision'
import { AI_PROMPTS } from '@mx-space/ai/prompts'
import {
  createModelRuntime,
  createRuntimeForModelList,
  type IModelRuntime,
  type ModelInfo,
} from '@mx-space/ai/runtime'
import { Body, Get, HttpCode, Logger, Param, Post, Query } from '@nestjs/common'

import { ApiController } from '~/common/decorators/api-controller.decorator'
import { Auth } from '~/common/decorators/auth.decorator'
import { AppErrorCode, createAppException } from '~/common/errors'
import { OK_DATA } from '~/common/response/envelope.types'

import {
  commentDecisionQuestions,
  resolveCommentDecision,
} from '../comment/comment-decision'
import { ConfigsService } from '../configs/configs.service'
import {
  type RegistryModelsQueryDto,
  RegistryModelsQuerySchema,
} from './ai.schema'
import { AiService } from './ai.service'
import { type AIProviderCapability, AIProviderType } from './ai.types'
import { AiViews, type RegistryModelView } from './ai.views'

const REGISTRY_CACHE_TTL_MS = 5 * 60 * 1000

interface RegistryCacheEntry {
  value: RegistryModelView[]
  expiresAt: number
  refreshing: boolean
}

interface FetchModelsDto {
  providerId?: string
  type?: AIProviderType
  apiKey?: string
  endpoint?: string
  modelListUrl?: string
}

interface ProviderModelsResponse {
  providerId: string
  providerName: string
  providerType: AIProviderType
  models: ModelInfo[]
  error?: string
}

interface TestConnectionDto {
  providerId?: string
  type?: AIProviderType
  apiKey?: string
  endpoint?: string
  model?: string
  appendV1?: boolean
}

interface TestCommentReviewDto {
  text: string
  author?: string
}

@ApiController('ai')
export class AiController {
  private readonly logger = new Logger(AiController.name)
  private readonly registryCache = new Map<string, RegistryCacheEntry>()

  constructor(
    private readonly configsService: ConfigsService,
    private readonly aiService: AiService,
  ) {}

  @Get('/models')
  @Auth()
  async getAvailableModels(
    @Query('capability') capability?: AIProviderCapability,
  ): Promise<ProviderModelsResponse[]> {
    const aiConfig = await this.configsService.get('ai')
    const requestedCapability: AIProviderCapability =
      capability === 'image' ||
      capability === 'speech' ||
      capability === 'decision'
        ? capability
        : 'text'

    if (!aiConfig.providers?.length) {
      return []
    }

    const results: ProviderModelsResponse[] = []

    for (const provider of aiConfig.providers) {
      if (
        !provider.enabled ||
        (!provider.apiKey && provider.type !== AIProviderType.LobeHub) ||
        !(requestedCapability === 'text'
          ? (provider.capabilities?.text ?? true)
          : provider.capabilities?.[requestedCapability])
      ) {
        continue
      }

      try {
        if (requestedCapability === 'decision') {
          results.push({
            providerId: provider.id,
            providerName: provider.name,
            providerType: provider.type,
            models: await listDecisionModels(provider),
          })
          continue
        }
        const runtime = createModelRuntime(provider)
        const models = await this.fetchModelsFromRuntime(
          runtime,
          requestedCapability,
        )
        results.push({
          providerId: provider.id,
          providerName: provider.name,
          providerType: provider.type,
          models,
        })
      } catch (error: any) {
        results.push({
          providerId: provider.id,
          providerName: provider.name,
          providerType: provider.type,
          models: [],
          error: error.message || 'Unknown error',
        })
      }
    }

    return results
  }

  @Post('/models/list')
  @HttpCode(200)
  @Auth()
  async fetchModelsList(
    @Body() body: FetchModelsDto,
  ): Promise<{ models: ModelInfo[]; error?: string }> {
    const { type, apiKey, endpoint, modelListUrl } =
      await this.resolveModelListConfig(body)

    if (!type) {
      throw createAppException(AppErrorCode.AI_NOT_ENABLED, {
        message: 'Provider type is required',
      })
    }

    if (!apiKey && type !== AIProviderType.LobeHub) {
      throw createAppException(AppErrorCode.AI_NOT_ENABLED, {
        message: 'API key is required',
      })
    }

    try {
      if (type === AIProviderType.TypeSafe)
        return {
          models: await listDecisionModels({ apiKey: apiKey || '', endpoint }),
        }
      const runtime = createRuntimeForModelList(
        type,
        apiKey || '',
        endpoint,
        modelListUrl,
      )
      const models = await this.fetchModelsFromRuntime(runtime)
      return { models }
    } catch (error: any) {
      return {
        models: [],
        error: error.message || 'Unknown error',
      }
    }
  }

  @Post('/test')
  @HttpCode(200)
  @Auth()
  async testProviderConnection(
    @Body() body: TestConnectionDto,
  ): Promise<{ ok: boolean }> {
    const { providerId } = body
    const { type, apiKey, endpoint, model, appendV1 } =
      await this.resolveTestConfig(body)

    if (!type) {
      throw createAppException(AppErrorCode.AI_NOT_ENABLED, {
        message: 'Provider type is required',
      })
    }

    if (!apiKey && type !== AIProviderType.LobeHub) {
      throw createAppException(AppErrorCode.AI_NOT_ENABLED, {
        message: 'API key is required',
      })
    }

    if (!model) {
      throw createAppException(AppErrorCode.AI_NOT_ENABLED, {
        message: 'Model is required',
      })
    }

    try {
      if (type === AIProviderType.TypeSafe) {
        await requestDecision(
          { apiKey: apiKey || '', endpoint, defaultModel: model },
          'Hello',
          {
            language: {
              type: 'choice',
              instructions: 'Which language is this greeting?',
              criteria: { english: 'English', other: 'Another language' },
            },
          },
          AbortSignal.timeout(10000),
        )
        return OK_DATA
      }
      const runtime = createModelRuntime({
        id: providerId || 'test',
        name: providerId || 'test',
        type,
        apiKey: apiKey || '',
        endpoint,
        appendV1,
        defaultModel: model,
        enabled: true,
      })

      await runtime.generateText({
        prompt: 'Say "ok".',
        maxRetries: 0,
      })

      return OK_DATA
    } catch (error: any) {
      throw createAppException(AppErrorCode.AI_SERVICE_ERROR, {
        message: error?.message || 'AI test failed',
      })
    }
  }

  @Post('/comment-review/test')
  @HttpCode(200)
  @Auth()
  async testCommentReview(
    @Body() body: TestCommentReviewDto,
  ): Promise<{ isSpam: boolean; score?: number; reason?: string }> {
    const { text } = body

    if (!text?.trim()) {
      throw createAppException(AppErrorCode.AI_CONTENT_MISSING, {
        message: 'Comment text is required',
      })
    }

    const commentConfig = await this.configsService.get('commentOptions')
    if (!commentConfig.aiReview) {
      throw createAppException(AppErrorCode.AI_REVIEW_NOT_ENABLED)
    }

    if (commentConfig.decisionReview) {
      try {
        const answers = await this.aiService.decide(
          { text },
          commentDecisionQuestions(commentConfig.aiReviewType || 'binary'),
          AbortSignal.timeout(commentConfig.decisionTimeoutMs ?? 1000),
        )
        const decision = resolveCommentDecision(
          answers,
          commentConfig.decisionConfidence ?? 0.9,
          commentConfig.aiReviewThreshold ?? 5,
        )
        if (decision !== 'pending')
          return { isSpam: decision === 'rejected', reason: 'Decision model' }
      } catch {
        /* Unavailable decisions fall back to the configured language model. */
      }
    }

    try {
      const runtime = await this.aiService.getCommentReviewModel()

      const reviewType = commentConfig.aiReviewType || 'binary'
      const threshold = commentConfig.aiReviewThreshold || 5

      if (reviewType === 'score') {
        const promptConfig = AI_PROMPTS.comment.score(text)
        const result = await runtime.generateStructured({
          ...promptConfig,
          maxRetries: 0,
        })

        const { score, hasSensitiveContent } = result.output
        const isSpam = score > threshold || hasSensitiveContent === true

        let reason: string | undefined
        if (hasSensitiveContent) {
          reason = 'Contains sensitive content'
        } else if (isSpam) {
          reason = `Score ${score} exceeds threshold ${threshold}`
        }

        return { isSpam, score, reason }
      } else {
        const promptConfig = AI_PROMPTS.comment.spam(text)
        const result = await runtime.generateStructured({
          ...promptConfig,
          maxRetries: 0,
        })

        const { isSpam: rawIsSpam, hasSensitiveContent } = result.output
        const isSpam = rawIsSpam || hasSensitiveContent === true

        let reason: string | undefined
        if (hasSensitiveContent) {
          reason = 'Contains sensitive content'
        } else if (rawIsSpam) {
          reason = 'Flagged as spam comment'
        }

        return { isSpam, reason }
      }
    } catch (error: any) {
      throw createAppException(AppErrorCode.AI_SERVICE_ERROR, {
        message: error?.message || 'AI comment review test failed',
      })
    }
  }

  private async resolveModelListConfig(body: FetchModelsDto) {
    const needsLookup =
      !!body.providerId &&
      (!body.apiKey || !body.type || !body.endpoint || !body.modelListUrl)
    const storedProvider = needsLookup
      ? await this.configsService.getAiProviderById(body.providerId)
      : undefined

    return {
      providerId: body.providerId,
      type: body.type ?? storedProvider?.type,
      apiKey: body.apiKey || storedProvider?.apiKey,
      endpoint: body.endpoint ?? storedProvider?.endpoint,
      modelListUrl: body.modelListUrl ?? storedProvider?.modelListUrl,
    }
  }

  private async resolveTestConfig(body: TestConnectionDto) {
    const needsLookup =
      !!body.providerId &&
      (!body.apiKey ||
        !body.type ||
        !body.endpoint ||
        !body.model ||
        body.appendV1 === undefined)
    const storedProvider = needsLookup
      ? await this.configsService.getAiProviderById(body.providerId)
      : undefined

    return {
      type: body.type ?? storedProvider?.type,
      apiKey: body.apiKey || storedProvider?.apiKey,
      endpoint: body.endpoint ?? storedProvider?.endpoint,
      model: body.model ?? storedProvider?.defaultModel,
      appendV1: body.appendV1 ?? storedProvider?.appendV1,
    }
  }

  @Get('/models/:providerId')
  @Auth()
  async getModelsForProvider(
    @Param('providerId') providerId: string,
  ): Promise<ProviderModelsResponse> {
    const aiConfig = await this.configsService.get('ai')
    const provider = aiConfig.providers?.find((p) => p.id === providerId)

    if (!provider) {
      throw createAppException(AppErrorCode.AI_PROVIDER_NOT_FOUND, {
        providerId,
      })
    }

    if (!provider.enabled) {
      throw createAppException(AppErrorCode.AI_PROVIDER_DISABLED, {
        providerId,
      })
    }

    if (!(provider.capabilities?.text ?? true)) {
      throw createAppException(AppErrorCode.AI_PROVIDER_DISABLED, {
        providerId,
      })
    }

    if (!provider.apiKey && provider.type !== AIProviderType.LobeHub) {
      throw createAppException(AppErrorCode.AI_NOT_ENABLED, {
        message: `Provider ${providerId} has no API key configured`,
      })
    }

    try {
      const runtime = createModelRuntime(provider)
      const models = await this.fetchModelsFromRuntime(runtime)
      return {
        providerId: provider.id,
        providerName: provider.name,
        providerType: provider.type,
        models,
      }
    } catch (error: any) {
      return {
        providerId: provider.id,
        providerName: provider.name,
        providerType: provider.type,
        models: [],
        error: error.message || 'Unknown error',
      }
    }
  }

  @Get('/registry/models')
  @Auth()
  async getRegistryModels(
    @Query({ schema: RegistryModelsQuerySchema }) query: RegistryModelsQueryDto,
  ): Promise<RegistryModelView[]> {
    const { providerId } = query
    const now = Date.now()
    const cached = this.registryCache.get(providerId)

    if (cached && cached.expiresAt > now) {
      return cached.value
    }

    if (cached && !cached.refreshing) {
      cached.refreshing = true
      void this.refreshRegistryCache(providerId).finally(() => {
        const entry = this.registryCache.get(providerId)
        if (entry) entry.refreshing = false
      })
      return cached.value
    }

    const fresh = await this.loadRegistryModels(providerId)
    this.registryCache.set(providerId, {
      value: fresh,
      expiresAt: now + REGISTRY_CACHE_TTL_MS,
      refreshing: false,
    })
    return fresh
  }

  private async refreshRegistryCache(providerId: string): Promise<void> {
    try {
      const fresh = await this.loadRegistryModels(providerId)
      this.registryCache.set(providerId, {
        value: fresh,
        expiresAt: Date.now() + REGISTRY_CACHE_TTL_MS,
        refreshing: false,
      })
    } catch (error) {
      this.logger.warn(
        `registry cache refresh failed for ${providerId}: ${
          (error as Error).message
        }`,
      )
    }
  }

  private async loadRegistryModels(
    providerId: string,
  ): Promise<RegistryModelView[]> {
    let models: Model<Api>[]
    try {
      const { getBuiltinModels } =
        await import('@earendil-works/pi-ai/providers/all')
      models = getBuiltinModels(providerId as never) as Model<Api>[]
    } catch {
      return []
    }
    if (!Array.isArray(models) || models.length === 0) return []
    return models.map((m) =>
      AiViews.registryModel.parse({
        id: m.id,
        name: m.name,
        contextWindow: m.contextWindow,
        maxTokens: m.maxTokens,
        costs: {
          inputPerMillion: m.cost.input,
          outputPerMillion: m.cost.output,
          cachedInputPerMillion: m.cost.cacheRead,
        },
      } satisfies RegistryModelView),
    )
  }

  private async fetchModelsFromRuntime(
    runtime: IModelRuntime,
    capability: AIProviderCapability = 'text',
  ): Promise<ModelInfo[]> {
    if (!runtime.listModels) {
      return []
    }
    return runtime.listModels(capability)
  }
}
