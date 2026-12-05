import {
  canonicalizeLanguageTag,
  createAbortError,
  matchLanguage,
  throwIfAborted,
  toScriptLevelTag,
} from '@mx-space/ai'
import type { IModelRuntime, RuntimeConfig } from '@mx-space/ai/runtime'
import { runtimeUsageToGenerationUsage } from '@mx-space/ai/runtime'
import { buildSourceMetaHashes } from '@mx-space/ai/translation'
import { Inject, Injectable, Logger, type OnModuleInit } from '@nestjs/common'
import pLimit from 'p-limit'

import { AppErrorCode, createAppException } from '~/common/errors'
import { AppException } from '~/common/errors/exception.types'
import { BusinessEvents, EventScope } from '~/constants/business-event.constant'
import { CollectionRefTypes } from '~/constants/db.constant'
import {
  buildRefArticleMap,
  DatabaseService,
} from '~/processors/database/database.service'
import { EventManagerService } from '~/processors/helper/helper.event.service'
import { LexicalService } from '~/processors/helper/helper.lexical.service'
import {
  type CreateTaskOptions,
  type Task,
  type TaskExecuteContext,
  TaskQueueProcessor,
  TaskQueueService,
  TaskStatus,
} from '~/processors/task-queue'
import { ContentFormat } from '~/shared/types/content-format.type'
import { md5 } from '~/utils/tool.util'

import { ConfigsService } from '../../configs/configs.service'
import {
  AI_STREAM_IDLE_TIMEOUT_MS,
  AI_STREAM_LOCK_TTL,
  AI_STREAM_MAXLEN,
  AI_STREAM_READ_BLOCK_MS,
  AI_STREAM_RESULT_TTL,
} from '../ai.constants'
import { AiService } from '../ai.service'
import { AiGenerationMetricsService } from '../ai-generation-metrics/ai-generation-metrics.service'
import {
  emptyUsage,
  type GenerationUsage,
  mergeUsage,
} from '../ai-generation-metrics/ai-generation-metrics.types'
import { AiInFlightService } from '../ai-inflight/ai-inflight.service'
import type { AiStreamEvent } from '../ai-inflight/ai-inflight.types'
import {
  normalizeTargetLangs,
  resolveServedLanguage,
  resolveTargetLanguages,
} from '../ai-language.util'
import { AiTaskService } from '../ai-task/ai-task.service'
import {
  AITaskType,
  computeAITaskDedupKey,
  type TranslationAllTaskPayload,
  type TranslationBatchTaskPayload,
  type TranslationTaskPayload,
} from '../ai-task/ai-task.types'
import { buildGroupedWithOrphans } from '../grouped-with-orphans.util'
import { AiTranslationRepository } from './ai-translation.repository'
import type { GetTranslationsGroupedQueryDto } from './ai-translation.schema'
import type {
  ArticleContent,
  ArticleDocument,
  ArticleEventDocument,
  ArticleEventPayload,
} from './ai-translation.types'
import { type AITranslationModel } from './ai-translation.types-model'
import { BaseTranslationService } from './base-translation.service'
import { LexicalPartialTranslationBuilder } from './lexical-partial-translation.builder'
import { TranslationConsistencyService } from './translation-consistency.service'
import type { TranslationSourceSnapshot } from './translation-consistency.types'
import type { ITranslationStrategy } from './translation-strategy.interface'
import {
  LEXICAL_TRANSLATION_STRATEGY,
  MARKDOWN_TRANSLATION_STRATEGY,
} from './translation-strategy.interface'

function isDataEvent(event: ArticleEventPayload): event is { data: string } {
  return 'data' in event
}

function isIdEvent(event: ArticleEventPayload): event is { id: string } {
  return 'id' in event && typeof (event as { id?: unknown }).id === 'string'
}

const TRANSLATION_LANGUAGE_CONCURRENCY = 3

const ARTICLE_TYPE_STYLE_HINTS: Partial<Record<CollectionRefTypes, string>> = {
  [CollectionRefTypes.Post]: 'ARTICLE_TYPE: blog post',
  [CollectionRefTypes.Note]:
    'ARTICLE_TYPE: personal note (casual, diary-style)',
  [CollectionRefTypes.Page]:
    'ARTICLE_TYPE: standalone site page (informational)',
}

@Injectable()
export class AiTranslationService
  extends BaseTranslationService
  implements OnModuleInit
{
  private readonly logger = new Logger(AiTranslationService.name)

  constructor(
    private readonly aiTranslationRepository: AiTranslationRepository,
    private readonly databaseService: DatabaseService,
    private readonly translationConsistencyService: TranslationConsistencyService,
    private readonly lexicalPartialTranslationBuilder: LexicalPartialTranslationBuilder,
    private readonly configService: ConfigsService,
    private readonly aiService: AiService,
    private readonly aiInFlightService: AiInFlightService,
    private readonly eventManager: EventManagerService,
    private readonly taskProcessor: TaskQueueProcessor,
    private readonly taskQueueService: TaskQueueService,
    private readonly lexicalService: LexicalService,
    private readonly aiTaskService: AiTaskService,
    private readonly generationMetrics: AiGenerationMetricsService,
    @Inject(LEXICAL_TRANSLATION_STRATEGY)
    private readonly lexicalStrategy: ITranslationStrategy,
    @Inject(MARKDOWN_TRANSLATION_STRATEGY)
    private readonly markdownStrategy: ITranslationStrategy,
  ) {
    super()
  }

  private getStrategy(contentFormat?: string | null): ITranslationStrategy {
    return contentFormat === ContentFormat.Lexical
      ? this.lexicalStrategy
      : this.markdownStrategy
  }

  onModuleInit() {
    this.registerTaskHandlers()
  }

  private registerTaskHandlers() {
    // Translation handler
    this.taskProcessor.registerHandler({
      type: AITaskType.Translation,
      execute: async (
        payload: TranslationTaskPayload,
        context: TaskExecuteContext,
      ) => {
        await this.executeTranslationTask(payload, context)
      },
      buildRetryTask: (task) => this.buildTranslationRetryTask(task),
    })

    // Translation batch handler
    this.taskProcessor.registerHandler({
      type: AITaskType.TranslationBatch,
      execute: async (
        payload: TranslationBatchTaskPayload,
        context: TaskExecuteContext,
      ) => {
        await this.executeTranslationBatchTask(payload, context)
      },
    })

    // Translation all handler
    this.taskProcessor.registerHandler({
      type: AITaskType.TranslationAll,
      execute: async (
        payload: TranslationAllTaskPayload,
        context: TaskExecuteContext,
      ) => {
        await this.executeTranslationAllTask(payload, context)
      },
    })

    this.logger.log('AI translation task handlers registered')
  }

  private buildTranslationRetryTask(task: Task): CreateTaskOptions {
    if (task.status === TaskStatus.PartialFailed) {
      const payload = task.payload as unknown as TranslationTaskPayload
      const result = task.result as {
        translations?: Array<{ lang: string }>
      }
      const targetLangs = normalizeTargetLangs(payload.targetLanguages)
      const successLangs = new Set(
        normalizeTargetLangs(result?.translations?.map((t) => t.lang)),
      )
      const failedLangs = targetLangs.filter((lang) => !successLangs.has(lang))

      if (failedLangs.length > 0) {
        const retryPayload: TranslationTaskPayload = {
          refId: payload.refId,
          targetLanguages: failedLangs,
          force: payload.force,
          title: payload.title,
          refType: payload.refType,
        }
        return {
          type: AITaskType.Translation,
          payload: retryPayload as unknown as Record<string, unknown>,
          dedupKey: computeAITaskDedupKey(AITaskType.Translation, retryPayload),
          groupId: task.groupId,
        }
      }
    }

    return {
      type: task.type,
      payload: task.payload as Record<string, unknown>,
      dedupKey: `${task.type}:retry:${Date.now()}`,
      groupId: task.groupId,
    }
  }

  // NOTE: `executeTranslationTask` and `executeTranslationAllTask` share a
  // surface-level "loop + checkAborted + appendLog + updateProgress" shape, but
  // their per-iteration semantics differ enough to keep them apart:
  //   - this method tracks per-language failures + sets PartialFailed/Failed
  //     status, updates progress every iteration, and wraps each call in
  //     try/catch with re-throw on AbortError;
  //   - `executeTranslationAllTask` has no per-iteration try/catch (createTask
  //     never throws here), throttles progress updates to every 10 items, and
  //     reports `createdCount` rather than success/fail counts.
  // Extracting `forEachWithProgress` would force callers to thread these as
  // options and would make both call sites harder to read than they are now.
  private async executeTranslationTask(
    payload: TranslationTaskPayload,
    context: TaskExecuteContext,
  ) {
    this.checkAborted(context)

    const aiConfig = await this.configService.get('ai')
    const languages = normalizeTargetLangs(
      resolveTargetLanguages(
        payload.targetLanguages,
        aiConfig.translationTargetLanguages,
      ),
    )

    if (!languages.length) {
      await context.appendLog('warn', 'No target languages specified')
      return
    }

    await context.updateProgress(0, 'Starting translation', 0, languages.length)

    const translations: Array<{
      translationId: string
      lang: string
      title: string
    }> = []

    let failedCount = 0
    let done = 0

    const concurrency = Math.max(
      1,
      Math.min(10, aiConfig.translationLangConcurrency ?? 3),
    )
    const limit = pLimit(concurrency)

    // Reject when context.signal aborts so in-flight workers stop racing.
    let abortListener: (() => void) | undefined
    const abortPromise = new Promise<never>((_, reject) => {
      if (context.signal.aborted) {
        reject(createAbortError())
        return
      }
      abortListener = () => reject(createAbortError())
      context.signal.addEventListener('abort', abortListener, { once: true })
    })
    // Prevent unhandledRejection warnings when no worker races it (success path).
    abortPromise.catch(() => {})

    try {
      const settled = await Promise.allSettled(
        languages.map((lang, i) =>
          limit(async () => {
            throwIfAborted(context.signal)
            await context.appendLog(
              'info',
              `Translating to ${lang} (${i + 1}/${languages.length})`,
            )
            const langPush = async (ev: AiStreamEvent) => {
              if (ev.type === 'token') {
                context.streamPusher({ lang, chunk: ev.data })
              } else if (ev.type === 'partial') {
                context.streamPusher({
                  lang,
                  segmentId: ev.data.segmentId,
                  partial: ev.data.partial,
                  done: ev.data.done,
                })
              }
            }
            try {
              const result = await Promise.race([
                this.generateTranslation(
                  payload.refId,
                  lang,
                  context.incrementTokens,
                  context.signal,
                  langPush,
                  context.incrementCost,
                  context.taskId,
                  payload.force,
                ),
                abortPromise,
              ])
              translations.push({
                translationId: result.id,
                lang: result.lang,
                title: result.title,
              })
            } catch (error: any) {
              if (error?.name === 'AbortError') throw error
              failedCount++
              await context.appendLog(
                'error',
                `Failed to translate to ${lang}: ${error.message}`,
              )
            } finally {
              if (!context.signal.aborted) {
                const cur = ++done
                await context.updateProgress(
                  Math.round((cur / languages.length) * 100),
                  `Translated ${cur}/${languages.length}`,
                  cur,
                  languages.length,
                )
              }
            }
          }),
        ),
      )

      const abortRejection = settled.find(
        (s): s is PromiseRejectedResult =>
          s.status === 'rejected' && (s.reason as any)?.name === 'AbortError',
      )
      if (abortRejection) throw abortRejection.reason
    } finally {
      if (abortListener) {
        context.signal.removeEventListener('abort', abortListener)
      }
    }

    await context.setResult({ translations })

    // Set status based on results
    if (failedCount === languages.length) {
      // All failed
      context.setStatus(TaskStatus.Failed)
    } else if (failedCount > 0) {
      // Some failed
      context.setStatus(TaskStatus.PartialFailed)
    }
    // If no failures, status will default to Completed
  }

  private async executeTranslationBatchTask(
    payload: TranslationBatchTaskPayload,
    context: TaskExecuteContext,
  ) {
    this.checkAborted(context)

    const { refIds, targetLanguages } = payload
    const total = refIds.length

    await context.appendLog(
      'info',
      `Creating ${total} translation tasks for batch`,
    )

    // Fetch article info for all refIds
    const articleMap = await this.databaseService.getRefArticleMap(refIds)

    const createdTaskIds: string[] = []

    for (const refId of refIds) {
      this.checkAborted(context)

      const articleInfo = articleMap[refId]
      const result = await this.createTranslationSubTask(
        refId,
        targetLanguages,
        articleInfo,
        context.taskId,
      )

      if (result.created) {
        createdTaskIds.push(result.taskId)
        await context.appendLog(
          'info',
          `Created task for "${articleInfo?.title || refId}"`,
        )
      } else {
        await context.appendLog(
          'info',
          `Task already exists for "${articleInfo?.title || refId}": ${result.taskId}`,
        )
      }
    }

    await context.setResult({
      total,
      createdCount: createdTaskIds.length,
      taskIds: createdTaskIds,
      groupId: context.taskId,
    })

    await context.appendLog(
      'info',
      `Batch task completed: created ${createdTaskIds.length}/${total} tasks (groupId: ${context.taskId})`,
    )
  }

  private async executeTranslationAllTask(
    payload: TranslationAllTaskPayload,
    context: TaskExecuteContext,
  ) {
    this.checkAborted(context)

    const aiConfig = await this.configService.get('ai')
    const languages = resolveTargetLanguages(
      payload.targetLanguages,
      aiConfig.translationTargetLanguages,
    )

    if (!languages.length) {
      await context.appendLog('warn', 'No target languages specified')
      return
    }

    await context.appendLog('info', 'Fetching all articles for translation')

    const { posts, notes, pages } =
      await this.databaseService.findAllArticlesForTranslation()

    const articleMap = buildRefArticleMap({ posts, notes, pages })

    const allArticleIds = Object.keys(articleMap)
    const total = allArticleIds.length

    if (total === 0) {
      await context.appendLog('info', 'No articles found for translation')
      await context.setResult({ total: 0, createdCount: 0 })
      return
    }

    await context.appendLog(
      'info',
      `Found ${total} articles to translate to ${languages.join(', ')}`,
    )
    await context.updateProgress(
      0,
      `Creating tasks for ${total} articles`,
      0,
      total,
    )

    const createdTaskIds: string[] = []

    for (let i = 0; i < allArticleIds.length; i++) {
      this.checkAborted(context)

      const refId = allArticleIds[i]
      const articleInfo = articleMap[refId]

      const result = await this.createTranslationSubTask(
        refId,
        languages,
        articleInfo,
        context.taskId,
      )
      if (result.created) {
        createdTaskIds.push(result.taskId)
      }

      // Update progress every 10 items
      if ((i + 1) % 10 === 0 || i === allArticleIds.length - 1) {
        const progress = Math.round(((i + 1) / total) * 100)
        await context.updateProgress(
          progress,
          `Created ${createdTaskIds.length} tasks`,
          i + 1,
          total,
        )
      }
    }

    await context.setResult({
      total,
      createdCount: createdTaskIds.length,
      taskIds: createdTaskIds,
      groupId: context.taskId,
    })

    await context.appendLog(
      'info',
      `All task completed: created ${createdTaskIds.length}/${total} translation tasks (groupId: ${context.taskId})`,
    )
  }

  private async createTranslationSubTask(
    refId: string,
    targetLanguages: string[] | undefined,
    articleInfo: { title: string; type: CollectionRefTypes } | undefined,
    groupId: string,
  ) {
    const taskPayload: TranslationTaskPayload = {
      refId,
      targetLanguages,
      title: articleInfo?.title,
      refType: articleInfo?.type,
    }

    const dedupKey = computeAITaskDedupKey(AITaskType.Translation, taskPayload)
    return this.taskQueueService.createTask({
      type: AITaskType.Translation,
      payload: taskPayload as unknown as Record<string, unknown>,
      dedupKey,
      groupId,
      scope: 'ai',
    })
  }

  private checkAborted(context: TaskExecuteContext) {
    if (context.isAborted()) {
      throw createAbortError()
    }
  }

  async cancelActiveTranslationTasks(refId: string) {
    const results = await Promise.all(
      [TaskStatus.Running, TaskStatus.Pending].map((status) =>
        this.taskQueueService.getTasks({
          type: AITaskType.Translation,
          status,
          scope: 'ai',
          page: 1,
          size: 100,
          includeSubTasks: true,
        }),
      ),
    )
    const tasks = results.flatMap((r) => r.data)
    for (const task of tasks) {
      const payload = task.payload as Record<string, unknown> | undefined
      if (
        !payload ||
        typeof payload.refId !== 'string' ||
        payload.refId !== refId
      )
        continue
      try {
        await this.taskQueueService.cancelTask(task.id)
        this.logger.log(
          `Cancelled stale translation task ${task.id} for article=${refId}`,
        )
      } catch {
        // task may already be completed
      }
    }
  }

  extractIdFromEvent(event: ArticleEventPayload): string | null {
    if (isDataEvent(event)) {
      return event.data ?? null
    }
    if (isIdEvent(event)) {
      return event.id
    }
    const { id } = event as ArticleEventDocument
    return (id as { toString?: () => string })?.toString?.() ?? null
  }

  /**
   * Fetch and validate an article for translation-related operations.
   */
  private async resolveArticleForTranslation(articleId: string): Promise<{
    document: ArticleDocument
    type:
      | CollectionRefTypes.Post
      | CollectionRefTypes.Note
      | CollectionRefTypes.Page
  }> {
    const article = await this.databaseService.findGlobalById(articleId)
    if (!article || !article.document) {
      throw createAppException(AppErrorCode.CONTENT_NOT_FOUND_CANT_PROCESS)
    }

    if (article.type === CollectionRefTypes.Recently) {
      throw createAppException(AppErrorCode.CONTENT_NOT_FOUND_CANT_PROCESS)
    }

    return {
      document: article.document as ArticleDocument,
      type: article.type,
    }
  }

  /**
   * Check whether a valid translation with a matching hash already exists in the database.
   */
  private async findValidTranslation(
    articleId: string,
    targetLang: string,
    document: ArticleDocument,
  ): Promise<AITranslationModel | null> {
    const translation = await this.aiTranslationRepository.findByRefAndLang(
      articleId,
      targetLang,
    )

    if (!translation) {
      return null
    }

    const sourceLang =
      this.getMetaLang(document) || translation.sourceLang || 'unknown'
    const currentHash = this.computeContentHash(
      this.toArticleContent(document),
      sourceLang,
    )

    if (translation.hash !== currentHash) {
      return null
    }

    return translation
  }

  /**
   * Wrap an existing translation in the stream format so it can be returned immediately.
   */
  private wrapAsImmediateStream(translation: AITranslationModel): {
    events: AsyncIterable<AiStreamEvent>
    result: Promise<AITranslationModel>
  } {
    const events = (async function* () {
      yield { type: 'done' as const, data: { resultId: translation.id } }
    })()

    return {
      events,
      result: Promise.resolve(translation),
    }
  }

  private buildTranslationKey(
    articleId: string,
    targetLang: string,
    content: ArticleContent,
  ): string {
    return md5(
      JSON.stringify({
        feature: 'translation',
        articleId,
        targetLang,
        contentFormat: content.contentFormat,
        title: content.title,
        text: content.text,
        content: content.content ?? null,
        subtitle: content.subtitle ?? null,
        summary: content.summary ?? null,
        tags: content.tags ?? null,
      }),
    )
  }

  private buildSourceSnapshots(
    content: ArticleContent,
  ): AITranslationModel['sourceBlockSnapshots'] {
    if (content.contentFormat !== ContentFormat.Lexical || !content.content) {
      return undefined
    }
    return this.lexicalService.extractRootBlocks(content.content).map((b) => ({
      id: b.id ?? '',
      fingerprint: b.fingerprint,
      type: b.type,
      index: b.index,
    }))
  }

  private buildSourceMetaHashes(
    content: ArticleContent,
  ): AITranslationModel['sourceMetaHashes'] {
    return buildSourceMetaHashes(content)
  }

  private composeStyleHints(
    aiConfig: { translationStyleHints?: string },
    refType?: CollectionRefTypes,
  ): string | undefined {
    const parts = [
      aiConfig.translationStyleHints?.trim(),
      refType ? ARTICLE_TYPE_STYLE_HINTS[refType] : undefined,
    ].filter(Boolean)
    return parts.length ? parts.join('\n') : undefined
  }

  private async translateContentStream(
    content: ArticleContent,
    targetLang: string,
    push?: (event: AiStreamEvent) => Promise<void>,
    onToken?: (count?: number) => Promise<void>,
    signal?: AbortSignal,
    existing?: AITranslationModel | null,
    onCost?: (usd: number) => Promise<void>,
    refType?: CollectionRefTypes,
    onUsage?: RuntimeConfig['onUsage'],
  ) {
    const { runtime, info } =
      await this.aiService.getTranslationModelWithInfo(onUsage)
    const strategy = this.getStrategy(content.contentFormat)
    const aiConfig = await this.configService.get('ai')

    let reviewerRuntime: IModelRuntime | undefined
    if (aiConfig.enableTranslationReview) {
      try {
        reviewerRuntime =
          await this.aiService.getTranslationReviewModel(onUsage)
      } catch (error) {
        this.logger.warn(
          `Translation reviewer runtime resolution failed; review disabled for this run: ${error instanceof Error ? error.message : String(error)}`,
        )
      }
    }

    return strategy.translate(content, targetLang, runtime, info, {
      push,
      onToken,
      onCost,
      signal,
      existing,
      reviewerRuntime,
      styleHints: this.composeStyleHints(aiConfig, refType),
    })
  }

  async generateTranslation(
    articleId: string,
    targetLang: string,
    onToken?: (count?: number) => Promise<void>,
    signal?: AbortSignal,
    push?: (event: AiStreamEvent) => Promise<void>,
    onCost?: (usd: number) => Promise<void>,
    taskId?: string,
    force?: boolean,
  ): Promise<AITranslationModel> {
    const startedAt = Date.now()
    const aiConfig = await this.configService.get('ai')
    if (!aiConfig.enableTranslation) {
      throw createAppException(AppErrorCode.AI_NOT_ENABLED)
    }

    const { document, type } =
      await this.resolveArticleForTranslation(articleId)

    this.logger.log(
      `AI translation start: article=${articleId} target=${targetLang}`,
    )

    try {
      const { result } = await this.runTranslationGeneration(
        articleId,
        targetLang,
        type,
        document,
        onToken,
        signal,
        push,
        onCost,
        taskId,
        force,
      )
      const translated = await result
      this.logger.log(
        `AI translation done: article=${articleId} target=${targetLang} ms=${
          Date.now() - startedAt
        }`,
      )
      return translated
    } catch (error: any) {
      if (error instanceof AppException || error.name === 'AbortError') {
        throw error
      }
      this.logger.error(
        `AI translation failed for article ${articleId}: ${error.message}`,
        error.stack,
      )
      throw createAppException(AppErrorCode.AI_SERVICE_ERROR, {
        message: error.message,
      })
    }
  }

  private async runTranslationGeneration(
    articleId: string,
    targetLang: string,
    refType: CollectionRefTypes,
    document: ArticleDocument,
    onToken?: (count?: number) => Promise<void>,
    signal?: AbortSignal,
    taskPush?: (event: AiStreamEvent) => Promise<void>,
    onCost?: (usd: number) => Promise<void>,
    taskId?: string,
    force?: boolean,
  ) {
    const content = this.toArticleContent(document)
    const sourceModified = document.modifiedAt ?? undefined
    const key = this.buildTranslationKey(articleId, targetLang, content)

    return this.aiInFlightService.runWithStream<AITranslationModel>({
      key,
      lockTtlSec: AI_STREAM_LOCK_TTL,
      resultTtlSec: AI_STREAM_RESULT_TTL,
      streamMaxLen: AI_STREAM_MAXLEN,
      readBlockMs: AI_STREAM_READ_BLOCK_MS,
      idleTimeoutMs: AI_STREAM_IDLE_TIMEOUT_MS,
      bypassResultCache: force,
      onLeader: async ({ push }) => {
        // Still read `existing` unconditionally on force: it backs the
        // sourceModifiedAt fallback and the create/update event choice below,
        // even though force skips it as the incremental-reuse input.
        const existing = await this.aiTranslationRepository.findByRef(
          articleId,
          refType,
          targetLang,
        )

        const fanoutPush = taskPush
          ? async (event: AiStreamEvent) => {
              await push(event)
              await taskPush(event)
            }
          : push

        let usage: GenerationUsage = emptyUsage()
        const trackUsage: NonNullable<RuntimeConfig['onUsage']> = (
          reported,
        ) => {
          usage = mergeUsage(
            usage,
            runtimeUsageToGenerationUsage(reported) ?? { cost: null },
          )
        }

        const translated = await this.translateContentStream(
          content,
          targetLang,
          fanoutPush,
          onToken,
          signal,
          force ? undefined : existing,
          onCost,
          refType,
          trackUsage,
        )
        const sourceLang =
          canonicalizeLanguageTag(this.getMetaLang(document)) ??
          canonicalizeLanguageTag(translated.sourceLang) ??
          translated.sourceLang
        const hash = this.computeContentHash(content, sourceLang)

        // Build source snapshots for future incremental translations
        const sourceSnapshots = this.buildSourceSnapshots(content)
        const sourceMetaHashes = this.buildSourceMetaHashes(content)

        const persisted = await this.aiTranslationRepository.upsert({
          hash,
          refId: articleId,
          refType,
          lang: targetLang,
          sourceLang,
          title: translated.title,
          text: translated.text,
          subtitle: translated.subtitle ?? null,
          summary: translated.summary ?? null,
          tags: translated.tags ?? [],
          sourceModifiedAt:
            sourceModified ?? existing?.sourceModifiedAt ?? null,
          aiModel: translated.aiModel,
          aiProvider: translated.aiProvider,
          contentFormat: translated.contentFormat ?? null,
          content: translated.content ?? null,
          sourceBlockSnapshots: sourceSnapshots,
          sourceMetaHashes,
        })

        await this.generationMetrics.record({
          resourceType: 'translation',
          resourceId: persisted.id,
          refId: articleId,
          lang: targetLang,
          taskId: taskId ?? null,
          providerId: translated.aiProvider,
          model: translated.aiModel,
          usage,
        })

        const hydrated =
          (await this.aiTranslationRepository.findById(persisted.id)) ??
          persisted

        if (existing) {
          this.logger.log(
            `AI translation updated: article=${articleId} target=${targetLang}`,
          )
          this.emitTranslationEvent(BusinessEvents.TRANSLATION_UPDATE, hydrated)
        } else {
          this.logger.log(
            `AI translation created: article=${articleId} target=${targetLang}`,
          )
          this.emitTranslationEvent(BusinessEvents.TRANSLATION_CREATE, hydrated)
        }

        return { result: hydrated, resultId: persisted.id }
      },
      parseResult: async (resultId) => {
        const doc = await this.aiTranslationRepository.findById(resultId)
        if (!doc) {
          throw createAppException(AppErrorCode.AI_TRANSLATION_NOT_FOUND)
        }
        return doc
      },
    })
  }

  async streamTranslationForArticle(
    articleId: string,
    targetLang: string,
  ): Promise<{
    events: AsyncIterable<AiStreamEvent>
    result: Promise<AITranslationModel>
  }> {
    const aiConfig = await this.configService.get('ai')
    if (!aiConfig.enableTranslation) {
      throw createAppException(AppErrorCode.AI_NOT_ENABLED)
    }

    // Gate the public stream path on visibility, matching the read path
    // (`getTranslationForArticle`) so drafts / protected articles never leak.
    const { article, document } = await this.loadVisibleArticleOrThrow(
      articleId,
      { blockPremium: true },
    )
    const { type } = article

    const existingLangs = (
      await this.aiTranslationRepository.listByRefId(articleId)
    ).map((t) => t.lang)
    const lang =
      matchLanguage(targetLang, existingLangs) ?? toScriptLevelTag(targetLang)
    if (!lang) {
      throw createAppException(AppErrorCode.AI_INVALID_PARAMETER, {
        message: `Invalid language tag: ${targetLang}`,
      })
    }

    // Check whether a valid translation (matching hash) already exists in the database.
    const existingTranslation = await this.findValidTranslation(
      articleId,
      lang,
      document,
    )

    if (existingTranslation) {
      this.logger.debug(
        `Translation cache hit: article=${articleId} lang=${lang}`,
      )
      return this.wrapAsImmediateStream(existingTranslation)
    }

    return this.runTranslationGeneration(articleId, lang, type, document)
  }

  private emitTranslationEvent(
    eventType: BusinessEvents,
    translation: AITranslationModel,
  ) {
    // `translation` can be a live persistence object. Its array fields may carry
    // non-cloneable internals that fail the gateway's `structuredClone()`.
    // Materialize `tags` into a plain array before emitting.
    const tags = Array.isArray(translation.tags)
      ? [...translation.tags]
      : translation.tags

    const payload = {
      id: translation.id,
      refId: translation.refId,
      refType: translation.refType,
      lang: translation.lang,
      sourceLang: translation.sourceLang,
      title: translation.title,
      text: translation.text,
      subtitle: translation.subtitle,
      summary: translation.summary,
      tags,
      hash: translation.hash,
      aiModel: translation.aiModel,
      aiProvider: translation.aiProvider,
    }

    this.eventManager.emit(eventType, payload, {
      scope: EventScope.TO_SYSTEM_VISITOR,
    })
  }

  async generateTranslationsForLanguages(
    articleId: string,
    targetLanguages?: string[],
  ): Promise<AITranslationModel[]> {
    const aiConfig = await this.configService.get('ai')
    const languages = resolveTargetLanguages(
      targetLanguages,
      aiConfig.translationTargetLanguages,
    )

    if (!languages.length) {
      return []
    }

    const limit = pLimit(TRANSLATION_LANGUAGE_CONCURRENCY)
    const settled = await Promise.all(
      languages.map((lang) =>
        limit(async () => {
          try {
            return await this.generateTranslation(articleId, lang)
          } catch (error: any) {
            this.logger.error(
              `Failed to generate translation for ${articleId} to ${lang}: ${error.message}`,
            )
            return null
          }
        }),
      ),
    )

    return settled.filter((t): t is AITranslationModel => t !== null)
  }

  async resolveServedLanguage(lang?: string): Promise<string | undefined> {
    if (!canonicalizeLanguageTag(lang)) return undefined
    const aiConfig = await this.configService.get('ai')
    return resolveServedLanguage(lang, aiConfig?.translationTargetLanguages)
  }

  async findCachedTitlesByRefIds(
    refIds: string[],
    lang: string,
  ): Promise<Map<string, string>> {
    if (!refIds.length || !lang) return new Map()
    const rows =
      typeof this.aiTranslationRepository.listTitlesByRefIdsAndLang ===
      'function'
        ? await this.aiTranslationRepository.listTitlesByRefIdsAndLang(
            refIds,
            lang,
          )
        : await this.aiTranslationRepository.listByRefIdsAndLang(refIds, lang)
    const map = new Map<string, string>()
    for (const row of rows) {
      if (row.refId && row.title) {
        map.set(row.refId, row.title)
      }
    }
    return map
  }

  async getTranslationsByRefId(refId: string) {
    const [article, translations] = await Promise.all([
      this.databaseService.findGlobalById(refId),
      this.aiTranslationRepository.listByRefId(refId),
    ])
    if (!article) {
      throw createAppException(AppErrorCode.CONTENT_NOT_FOUND, { id: refId })
    }

    return {
      translations: await this.generationMetrics.attachLatest(
        'translation',
        translations,
      ),
      article,
    }
  }

  async getTranslationById(id: string) {
    const doc = await this.aiTranslationRepository.findById(id)
    if (!doc) {
      throw createAppException(AppErrorCode.AI_TRANSLATION_NOT_FOUND)
    }
    return doc
  }

  async getAllTranslationsGrouped(query: GetTranslationsGroupedQueryDto) {
    const { data, pagination } =
      await buildGroupedWithOrphans<AITranslationModel>({
        page: query.page,
        size: query.size,
        search: query.search,
        databaseService: this.databaseService,
        fetchCandidateArticles: () =>
          this.databaseService.findAllArticlesForTranslation(),
        fetchRecordsPage: (page, size, refIds) =>
          this.aiTranslationRepository.groupByRefIdPaginated(
            page,
            size,
            refIds,
          ),
        fetchRecordsDistinctRefIds: (refIds) =>
          this.aiTranslationRepository.findDistinctRefIds(refIds),
        fetchItemsByRefIds: async (refIds) =>
          this.generationMetrics.attachLatest(
            'translation',
            await this.aiTranslationRepository.listByRefIds(refIds),
          ),
        getItemRefId: (item) => item.refId,
      })
    return {
      data: data.map((row) => ({
        article: row.article,
        translations: row.items,
      })),
      pagination,
    }
  }

  async updateTranslation(
    id: string,
    data: {
      title?: string
      text?: string
      subtitle?: string | null
      summary?: string
      tags?: string[]
      content?: string
    },
  ) {
    const existing = await this.aiTranslationRepository.findById(id)
    if (!existing) {
      throw createAppException(AppErrorCode.AI_TRANSLATION_NOT_FOUND)
    }

    const patch: Parameters<typeof this.aiTranslationRepository.updateById>[1] =
      {}
    if (data.title !== undefined) patch.title = data.title
    if (data.subtitle !== undefined) patch.subtitle = data.subtitle ?? null
    if (data.summary !== undefined) patch.summary = data.summary
    if (data.tags !== undefined) patch.tags = data.tags

    if (data.content !== undefined) {
      patch.content = data.content
      patch.text =
        data.text !== undefined
          ? data.text
          : this.lexicalService.lexicalToMarkdown(data.content)
    } else if (data.text !== undefined) {
      patch.text = data.text
    }

    const updated = await this.aiTranslationRepository.updateById(id, patch)
    if (!updated) {
      throw createAppException(AppErrorCode.AI_TRANSLATION_NOT_FOUND)
    }
    return updated
  }

  async deleteTranslation(id: string) {
    // Read the row before delete so the emitted payload identifies which
    // (refType, refId, lang) was removed — search-side listeners need it.
    const existing = await this.aiTranslationRepository.findById(id)
    const deletedCount = await this.aiTranslationRepository.deleteById(id)
    if (deletedCount === 0) {
      throw createAppException(AppErrorCode.AI_TRANSLATION_NOT_FOUND)
    }
    await this.generationMetrics.deleteByResource('translation', id)
    if (existing) {
      this.eventManager.emit(
        BusinessEvents.TRANSLATION_DELETE,
        {
          refId: existing.refId,
          refType: existing.refType,
          lang: existing.lang,
        },
        { scope: EventScope.TO_SYSTEM },
      )
    }
  }

  async deleteTranslationsByRefId(refId: string) {
    // Capture the rows we're about to drop so listeners can clean up the
    // corresponding search-document rows in their own languages.
    const existing = await this.aiTranslationRepository.listByRefId(refId)
    await this.aiTranslationRepository.deleteForRefId(refId)
    for (const row of existing) {
      await this.generationMetrics.deleteByResource(
        'translation',
        String(row.id),
      )
      this.eventManager.emit(
        BusinessEvents.TRANSLATION_DELETE,
        { refId: row.refId, refType: row.refType, lang: row.lang },
        { scope: EventScope.TO_SYSTEM },
      )
    }
  }

  private async loadVisibleArticleOrThrow(
    articleId: string,
    options?: { ignoreVisibility?: boolean; blockPremium?: boolean },
  ) {
    const article = await this.databaseService.findGlobalById(articleId)
    if (!article || !article.document) {
      throw createAppException(AppErrorCode.CONTENT_NOT_FOUND, {
        id: articleId,
      })
    }

    if (!options?.ignoreVisibility && !this.isArticleVisible(article)) {
      if (article.type === CollectionRefTypes.Post) {
        throw createAppException(AppErrorCode.POST_HIDDEN_OR_ENCRYPTED)
      }
      throw createAppException(AppErrorCode.NOTE_FORBIDDEN)
    }

    if (
      options?.blockPremium &&
      article.type === CollectionRefTypes.Post &&
      (article.document as ArticleDocument as { isPremium?: boolean | null })
        .isPremium
    ) {
      throw createAppException(AppErrorCode.POST_HIDDEN_OR_ENCRYPTED)
    }

    return { article, document: article.document as ArticleDocument }
  }

  async getTranslationForArticle(
    articleId: string,
    targetLang: string,
    options?: { ignoreVisibility?: boolean },
  ): Promise<AITranslationModel | null> {
    const [{ document }, translations] = await Promise.all([
      this.loadVisibleArticleOrThrow(articleId, {
        ...options,
        blockPremium: true,
      }),
      this.aiTranslationRepository.listByRefId(articleId),
    ])
    const translation = this.matchTranslation(translations, targetLang)

    if (!translation) {
      return null
    }

    const snapshot = this.buildSnapshotFromDocument(articleId, document)
    const status =
      this.translationConsistencyService.evaluateTranslationFreshness(
        snapshot,
        translation,
      )

    if (status === 'valid') {
      return translation
    }

    if (status !== 'stale') {
      return null
    }

    const partial = this.lexicalPartialTranslationBuilder.build(
      this.toArticleContent(document),
      translation,
    )

    return partial?.translation ?? null
  }

  private matchTranslation<T extends { lang: string; sourceLang: string }>(
    translations: T[],
    targetLang: string,
  ): T | null {
    const sourceLang = canonicalizeLanguageTag(translations[0]?.sourceLang)
    const matched = matchLanguage(targetLang, [
      ...(sourceLang ? [sourceLang] : []),
      ...translations.map((t) => t.lang),
    ])
    if (!matched || matched === sourceLang) return null
    return (
      translations.find((t) => canonicalizeLanguageTag(t.lang) === matched) ??
      null
    )
  }

  async getValidTranslationsForArticles(
    articles: TranslationSourceSnapshot[],
    targetLang: string,
    options?: { includeBody?: boolean; includeModel?: boolean },
  ): Promise<{
    validTranslations: Map<string, AITranslationModel>
    staleRefIds: string[]
  }> {
    if (!articles.length) {
      return { validTranslations: new Map(), staleRefIds: [] }
    }

    const refIds = articles.map((article) => article.id)
    const translations =
      typeof this.aiTranslationRepository.listForReadByRefIdsAndLang ===
      'function'
        ? await this.aiTranslationRepository.listForReadByRefIdsAndLang(
            refIds,
            targetLang,
            options,
          )
        : await this.aiTranslationRepository.listByRefIdsAndLang(
            refIds,
            targetLang,
          )

    if (!translations.length) {
      return { validTranslations: new Map(), staleRefIds: [] }
    }

    const result =
      this.translationConsistencyService.partitionValidAndStaleTranslations(
        articles,
        translations,
      )

    if (result.unknownTranslations.size) {
      const unknownTranslations = [...result.unknownTranslations.values()]
      const trulyStaleRefIds =
        await this.translationConsistencyService.filterTrulyStaleTranslations(
          unknownTranslations,
        )
      const trulyStaleRefIdSet = new Set(trulyStaleRefIds)

      for (const [refId, translation] of result.unknownTranslations) {
        if (trulyStaleRefIdSet.has(refId)) {
          if (!result.staleRefIds.includes(refId)) {
            result.staleRefIds.push(refId)
          }
          continue
        }

        result.validTranslations.set(refId, translation)
      }
    }

    return result
  }

  async getAvailableLanguagesForArticle(articleId: string): Promise<string[]> {
    const [article, translations] = await Promise.all([
      this.databaseService.findGlobalById(articleId),
      this.aiTranslationRepository.listByRefId(articleId),
    ])
    if (!article || !article.document || !this.isArticleVisible(article)) {
      return []
    }

    const document = article.document as ArticleDocument

    if (!translations.length) {
      return []
    }

    const snapshot = this.buildSnapshotFromDocument(articleId, document)

    return translations
      .filter(
        (t) =>
          this.translationConsistencyService.evaluateTranslationFreshness(
            snapshot,
            t,
          ) === 'valid',
      )
      .map((t) => t.lang)
  }

  private buildSnapshotFromDocument(
    articleId: string,
    document: ArticleDocument,
  ): TranslationSourceSnapshot {
    const content = this.toArticleContent(document)
    return {
      ...content,
      id: articleId,
      subtitle: content.subtitle ?? undefined,
      summary: content.summary ?? undefined,
      meta: (document.meta ?? undefined) as { lang?: string } | undefined,
      modifiedAt: document.modifiedAt,
      createdAt: document.createdAt,
    }
  }

  async getTranslationAndAvailableLanguages(
    articleId: string,
    targetLang?: string,
    options?: { ignoreVisibility?: boolean },
  ): Promise<{
    availableTranslations: string[]
    sourceLang: string | null
    translation: AITranslationModel | null
  }> {
    const [{ document }, translations] = await Promise.all([
      this.loadVisibleArticleOrThrow(articleId, options),
      this.aiTranslationRepository.listByRefId(articleId),
    ])

    if (!translations.length) {
      return { availableTranslations: [], sourceLang: null, translation: null }
    }

    const rawSourceLang = translations[0]?.sourceLang ?? null
    const sourceLang = canonicalizeLanguageTag(rawSourceLang) ?? rawSourceLang

    const snapshot = this.buildSnapshotFromDocument(articleId, document)
    const validLangs: string[] = []
    const servable = new Map<
      string,
      { translation: AITranslationModel; stale: boolean }
    >()

    for (const t of translations) {
      const status =
        this.translationConsistencyService.evaluateTranslationFreshness(
          snapshot,
          t,
        )
      if (status !== 'valid' && status !== 'stale') continue
      const lang = canonicalizeLanguageTag(t.lang) ?? t.lang
      if (status === 'valid') validLangs.push(lang)
      if (!servable.has(lang)) {
        servable.set(lang, { translation: t, stale: status === 'stale' })
      }
    }

    const matchedLang = matchLanguage(targetLang, [
      ...(sourceLang ? [sourceLang] : []),
      ...servable.keys(),
    ])
    const matched =
      matchedLang && matchedLang !== sourceLang
        ? servable.get(matchedLang)
        : undefined
    const matchedTranslation = !matched
      ? null
      : matched.stale
        ? (this.lexicalPartialTranslationBuilder.build(
            this.toArticleContent(document),
            matched.translation,
          )?.translation ?? null)
        : matched.translation

    return {
      availableTranslations: validLangs,
      sourceLang,
      translation: matchedTranslation,
    }
  }
}
