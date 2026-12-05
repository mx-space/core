import { Body, Delete, Get, Param, Patch, Query } from '@nestjs/common'

import { ApiController } from '~/common/decorators/api-controller.decorator'
import { Auth } from '~/common/decorators/auth.decorator'
import { BypassCaseTransform } from '~/common/decorators/bypass-case-transform.decorator'
import { CurrentReaderId } from '~/common/decorators/current-user.decorator'
import { IpLocation, type IpRecord } from '~/common/decorators/ip.decorator'
import { Lang } from '~/common/decorators/lang.decorator'
import { HasAdminAccess } from '~/common/decorators/role.decorator'
import { AppErrorCode, createAppException } from '~/common/errors'
import { withMeta } from '~/common/response/envelope.types'
import type {
  ArticleTranslation,
  EnrichmentEntry,
  PaywallMeta,
} from '~/common/response/meta.types'
import { MetaObjectBuilder } from '~/common/response/meta-builder'
import { TranslationEntryService } from '~/modules/ai/ai-translation/translation-entry.service'
import {
  type EntitledPost,
  EntitlementService,
} from '~/modules/membership/entitlement.service'
import { CountingService } from '~/processors/helper/helper.counting.service'
import {
  applyArticleTranslationInPlace,
  applyTranslationEntriesInPlace,
  type ArticleTranslationInput,
  buildArticleTranslationMeta,
  buildTagGlossary,
  type EntryMaps,
  type EntryRule,
  TranslationService,
} from '~/processors/helper/helper.translation.service'
import {
  renderTeaserText,
  resolveEffectivePreviewBlocks,
  truncateLexicalContent,
} from '~/processors/helper/lexical-truncate.util'
import { type EntityIdDto, EntityIdSchema } from '~/shared/dto/id.dto'

import { AiInsightsService } from '../ai/ai-insights/ai-insights.service'
import { parseLanguageCode } from '../ai/ai-language.util'
import { AiSummaryService } from '../ai/ai-summary/ai-summary.service'
import { AiTtsQueryService } from '../ai/ai-tts/ai-tts-query.service'
import { CollabRepository } from '../draft/collab.repository'
import { DraftRefType } from '../draft/draft.enum'
import { EnrichmentService } from '../enrichment/enrichment.service'
import { SnippetService } from '../snippet/snippet.service'
import {
  type CategoryAndSlugDto,
  CategoryAndSlugSchema,
  type PartialPostDto,
  PartialPostSchema,
  type PostDetailQueryDto,
  PostDetailQuerySchema,
  type PostPagerDto,
  PostPagerSchema,
  type SetPostPublishStatusDto,
  SetPostPublishStatusSchema,
} from './post.schema'
import { PostService } from './post.service'
import { PostMetaBuilder } from './post-meta-builder'
import { readPaywallMeta } from './post-paywall.util'

const CATEGORY_NAME_RULES: ReadonlyArray<EntryRule> = [
  {
    path: 'category.name',
    keyPath: 'category.name',
    mode: 'entity',
    idField: 'id',
  },
]

const POST_LIST_TRANSLATION_FIELDS = [
  'title',
  'text',
  'summary',
  'content',
  'contentFormat',
] as const

@ApiController('posts')
export class PostController {
  constructor(
    private readonly postService: PostService,
    private readonly countingService: CountingService,
    private readonly translationService: TranslationService,
    private readonly aiInsightsService: AiInsightsService,
    private readonly aiSummaryService: AiSummaryService,
    private readonly aiTtsQueryService: AiTtsQueryService,
    private readonly enrichmentService: EnrichmentService,
    private readonly translationEntryService: TranslationEntryService,
    private readonly snippetService: SnippetService,
    private readonly entitlementService: EntitlementService,
    private readonly collabRepository: CollabRepository,
  ) {}

  private async applyPaywall(
    doc: Record<string, any>,
    isOwner: boolean,
    readerId?: string,
  ): Promise<PaywallMeta | null> {
    const { reason, locked } =
      await this.entitlementService.resolvePostEntitlement({
        post: doc as EntitledPost,
        isOwner,
        readerId,
      })
    if (reason === 'public') return null

    const { freeUntil } = readPaywallMeta(doc.meta)
    const purchase = await this.entitlementService.resolveArticlePurchaseMeta(
      doc.meta,
    )
    const previewBlocks = locked ? this.applyPaywallTeaser(doc) : undefined

    return {
      locked,
      ...(previewBlocks === undefined ? {} : { previewBlocks }),
      ...(freeUntil ? { freeUntil } : {}),
      entitlement: { reason },
      purchase,
    }
  }

  private applyPaywallTeaser(doc: Record<string, any>): number {
    const effectiveN = resolveEffectivePreviewBlocks(
      doc.content,
      (doc.meta as any)?.paywall?.previewBlocks,
    )
    doc.content = truncateLexicalContent(doc.content, effectiveN)
    doc.text = renderTeaserText(doc.content)
    return effectiveN
  }

  private async batchEntryTranslations(
    lang: string,
    posts: Array<
      | { category?: { id: unknown } | null; tags?: string[] | null }
      | null
      | undefined
    >,
  ): Promise<EntryMaps> {
    const categoryIds = new Set<string>()
    const tags = new Set<string>()
    for (const post of posts) {
      if (post?.category?.id) categoryIds.add(String(post.category.id))
      for (const tag of post?.tags ?? []) tags.add(tag)
    }
    return this.translationEntryService.getTranslationsBatch(lang, {
      entityLookups: categoryIds.size
        ? [{ keyPath: 'category.name', lookupKeys: categoryIds }]
        : [],
      dictLookups: tags.size
        ? [{ keyPath: 'post.tag', sourceTexts: tags }]
        : [],
    })
  }

  private applyTagGlossary(
    metaBuilder: MetaObjectBuilder<any>,
    entryMaps: EntryMaps,
  ) {
    const tags = buildTagGlossary(entryMaps)
    if (tags.length) metaBuilder.glossary({ tags })
  }

  @Get('/')
  async getPaginate(
    @Query({ schema: PostPagerSchema }) query: PostPagerDto,
    @HasAdminAccess() isAuthenticated: boolean,
    @Lang() lang?: string,
    @CurrentReaderId() readerId?: string,
  ) {
    const {
      size,
      page,
      year,
      sortBy,
      sortOrder,
      truncate,
      categoryIds,
      excludeAiWritten,
    } = query

    const res = await this.postService.listPaginated({
      size,
      page,
      year,
      categoryIds,
      excludeAiWritten,
      publishedOnly: !isAuthenticated,
      sortBy: sortBy as any,
      sortOrder: sortOrder === 'asc' ? 1 : -1,
      truncateText: truncate,
    })

    // With SQL-side truncation the snapshot text is partial — hand the
    // freshness check empty sources so it re-verifies hashes from the DB
    // instead of mismatching against truncated text.
    const articleInputs: ArticleTranslationInput[] = res.data
      .filter((doc) => typeof doc.text === 'string')
      .map((doc) => ({
        id: String(doc.id),
        title: doc.title,
        text: truncate ? '' : doc.text,
        summary: doc.summary,
        meta: doc.meta as { lang?: string } | undefined,
        contentFormat: doc.contentFormat,
        content: truncate ? undefined : doc.content,
        modifiedAt: doc.modifiedAt,
        createdAt: doc.createdAt,
      }))

    const [{ results: translationResults, meta: translationMeta }, entryMaps] =
      await Promise.all([
        this.translationService.collectArticleTranslations({
          articles: articleInputs,
          targetLang: lang,
          fields: POST_LIST_TRANSLATION_FIELDS,
        }),
        this.batchEntryTranslations(lang ?? '', res.data),
      ])

    for (const doc of res.data) {
      const tr = translationResults.get(String(doc.id))
      if (tr?.isTranslated) {
        applyArticleTranslationInPlace(doc as Record<string, any>, tr as any, {
          fields: POST_LIST_TRANSLATION_FIELDS,
        })
      }
    }

    if (lang) {
      for (const doc of res.data) {
        applyTranslationEntriesInPlace(
          doc as Record<string, any>,
          entryMaps,
          CATEGORY_NAME_RULES,
        )
      }
    }

    const entitlements = await this.entitlementService.resolvePostEntitlements({
      posts: res.data as EntitledPost[],
      isOwner: isAuthenticated,
      readerId,
    })
    for (const doc of res.data) {
      if (entitlements.get(String(doc.id))?.locked) {
        if (typeof doc.content === 'string') {
          this.applyPaywallTeaser(doc as Record<string, any>)
        } else {
          doc.text = ''
        }
        continue
      }

      if (truncate) {
        doc.text = doc.text.slice(0, truncate)
        doc.content = null
      }
    }

    const metaBuilder = new MetaObjectBuilder().view('card').pagination({
      page: res.pagination.currentPage,
      size: res.pagination.size,
      total: res.pagination.total,
      totalPages: res.pagination.totalPage,
    })

    if (translationMeta.size > 0) {
      metaBuilder.translation(translationMeta)
    }
    if (lang) this.applyTagGlossary(metaBuilder, entryMaps)

    return withMeta(res.data, metaBuilder.build())
  }

  @Get('/get-url/:slug')
  async getBySlug(@Param('slug') slug: string) {
    if (typeof slug !== 'string') {
      throw createAppException(AppErrorCode.POST_NOT_FOUND)
    }
    const doc = await this.postService.findBySlug(slug)
    if (!doc) {
      throw createAppException(AppErrorCode.POST_NOT_FOUND)
    }

    return {
      path: `/${doc.category?.slug}/${doc.slug}`,
    }
  }

  @Get('/latest')
  async getLatest(
    @IpLocation() ip: IpRecord,
    @HasAdminAccess() isAuthenticated: boolean,
    @Lang() lang?: string,
    @CurrentReaderId() readerId?: string,
  ) {
    const [last] = await this.postService.findRecent(1, {
      publishedOnly: !isAuthenticated,
    })
    if (!last) {
      throw createAppException(AppErrorCode.POST_NOT_FOUND)
    }
    if (!last.category?.slug)
      throw createAppException(AppErrorCode.POST_NOT_FOUND)
    return this.getByCateAndSlug(
      { category: last.category.slug, slug: last.slug },
      {} as any,
      ip,
      isAuthenticated,
      lang,
      readerId,
    )
  }

  @Get('/:id')
  @BypassCaseTransform(['meta'])
  async getById(
    @Param({ schema: EntityIdSchema }) params: EntityIdDto,
    @HasAdminAccess() isAuthenticated: boolean,
    @Lang() lang?: string,
    @CurrentReaderId() readerId?: string,
  ) {
    const { id } = params
    const doc = await this.postService.findById(id)
    if (!doc) {
      throw createAppException(AppErrorCode.POST_NOT_FOUND, { id })
    }

    if (!isAuthenticated && !doc.isPublished) {
      throw createAppException(AppErrorCode.POST_NOT_FOUND, { id })
    }

    const [translationResult, entryMaps] = await Promise.all([
      this.translationService.translateArticle({
        articleId: String(doc.id),
        targetLang: lang,
        allowHidden: Boolean(isAuthenticated),
        originalData: {
          title: doc.title,
          text: doc.text,
          summary: doc.summary,
          tags: doc.tags,
        },
      }),
      this.batchEntryTranslations(lang ?? '', [doc]),
    ])

    applyArticleTranslationInPlace(
      doc as Record<string, any>,
      translationResult,
    )

    if (lang) {
      applyTranslationEntriesInPlace(
        doc as Record<string, any>,
        entryMaps,
        CATEGORY_NAME_RULES,
      )
    }

    const paywall = await this.applyPaywall(
      doc as Record<string, any>,
      !!isAuthenticated,
      readerId,
    )

    const { enrichments, ...docData } =
      await this.enrichmentService.attachEnrichments(doc)

    const skillIds =
      Array.isArray(doc.meta?.skillIds) && doc.meta.skillIds.length > 0
        ? (doc.meta.skillIds as string[])
        : []
    const skills = await this.snippetService
      .findSkillBundlesByIds(skillIds, { includePrivate: !!isAuthenticated })
      .catch(() => [])

    const metaBuilder = new PostMetaBuilder()
      .view('detail')
      .enrichments(enrichments as Record<string, EnrichmentEntry>)

    const translationMap = new Map([
      [
        String(doc.id),
        {
          article: buildArticleTranslationMeta(
            translationResult,
            lang,
          ) as ArticleTranslation,
        },
      ],
    ])
    metaBuilder.translation(translationMap)
    if (lang) this.applyTagGlossary(metaBuilder, entryMaps)

    if (skills.length > 0) metaBuilder.skills(skills)

    if (paywall) metaBuilder.paywall(paywall)

    return withMeta(docData, metaBuilder.build())
  }

  @Get('/:category/:slug')
  @BypassCaseTransform(['meta'])
  async getByCateAndSlug(
    @Param({ schema: CategoryAndSlugSchema }) params: CategoryAndSlugDto,
    @Query({ schema: PostDetailQuerySchema }) query: PostDetailQueryDto,
    @IpLocation() { ip }: IpRecord,
    @HasAdminAccess() isAuthenticated?: boolean,
    @Lang() lang?: string,
    @CurrentReaderId() readerId?: string,
  ) {
    const { category, slug } = params
    const postDocument = await this.postService.getPostBySlug(
      category,
      slug,
      isAuthenticated,
    )
    if (!postDocument) {
      throw createAppException(AppErrorCode.POST_NOT_FOUND)
    }

    if (!isAuthenticated && !postDocument.isPublished) {
      throw createAppException(AppErrorCode.POST_NOT_FOUND)
    }

    const liked = await this.countingService.getThisRecordIsLiked(
      postDocument.id,
      ip,
    )

    const relatedList = Array.isArray((postDocument as any).related)
      ? ((postDocument as any).related as any[])
      : []
    const relatedIds = relatedList
      .map((item) => item?.id)
      .filter((id): id is string => Boolean(id))

    const insightsLang = parseLanguageCode(lang)
    const [
      translationResult,
      relatedTitleMap,
      entryMaps,
      hasInsightsInLocale,
      summaryDoc,
      ttsMeta,
    ] = await Promise.all([
      this.translationService.translateArticle({
        articleId: postDocument.id,
        targetLang: lang,
        allowHidden: Boolean(isAuthenticated),
        originalData: {
          title: postDocument.title,
          text: postDocument.text,
          summary: postDocument.summary,
          tags: postDocument.tags,
        },
      }),
      this.translationService.getCachedTitles(relatedIds, lang),
      this.batchEntryTranslations(lang ?? '', [postDocument]),
      this.aiInsightsService
        .hasInsightsInLang(postDocument.id, insightsLang)
        .catch(() => false),
      this.aiSummaryService.getSummaryForPublicMeta(
        postDocument.id,
        insightsLang,
      ),
      this.aiTtsQueryService
        .getMetaForArticle(
          postDocument.id,
          insightsLang,
          postDocument.modifiedAt,
        )
        .catch(() => ({ available: false as const })),
    ])

    applyArticleTranslationInPlace(
      postDocument as Record<string, any>,
      translationResult,
    )

    if (lang) {
      applyTranslationEntriesInPlace(
        postDocument as Record<string, any>,
        entryMaps,
        CATEGORY_NAME_RULES,
      )
    }

    const translatedRelated = relatedTitleMap.size
      ? relatedList.map((item) => {
          const refId = item?.id
          const translatedTitle = refId ? relatedTitleMap.get(refId) : undefined
          return translatedTitle ? { ...item, title: translatedTitle } : item
        })
      : relatedList

    const { related: _related, ...postEntity } = postDocument
    const paywall = await this.applyPaywall(
      postEntity as Record<string, any>,
      !!isAuthenticated,
      readerId,
    )
    const { enrichments, ...postData } =
      await this.enrichmentService.attachEnrichments(postEntity)

    const skillIds =
      Array.isArray(postDocument.meta?.skillIds) &&
      postDocument.meta.skillIds.length > 0
        ? (postDocument.meta.skillIds as string[])
        : []
    const skills = await this.snippetService
      .findSkillBundlesByIds(skillIds, { includePrivate: !!isAuthenticated })
      .catch(() => [])

    const metaBuilder = new PostMetaBuilder()
      .view('detail')
      .interaction({ isLiked: liked })
      .related(translatedRelated)
      .insights({ hasInLocale: hasInsightsInLocale })
      .tts(paywall?.locked ? { available: false } : ttsMeta)
      .enrichments(enrichments as Record<string, EnrichmentEntry>)

    if (summaryDoc) {
      metaBuilder.summary({
        id: summaryDoc.id,
        text: summaryDoc.summary,
        lang: summaryDoc.lang ?? insightsLang,
        createdAt: summaryDoc.createdAt,
      })
    }

    const translationMap = new Map([
      [
        String(postDocument.id),
        {
          article: buildArticleTranslationMeta(
            translationResult,
            lang,
          ) as ArticleTranslation,
        },
      ],
    ])
    metaBuilder.translation(translationMap)
    if (lang) this.applyTagGlossary(metaBuilder, entryMaps)

    if (skills.length > 0) metaBuilder.skills(skills)

    if (paywall) metaBuilder.paywall(paywall)

    const postId = String(postDocument.id)
    const coAuthors = await this.collabRepository.coAuthorsByRef(
      DraftRefType.Post,
      [postId],
    )
    return withMeta(
      { ...postData, coAuthors: coAuthors.get(postId) ?? [] },
      metaBuilder.build(),
    )
  }

  @Patch('/:id')
  @Auth()
  async patch(
    @Param({ schema: EntityIdSchema }) params: EntityIdDto,
    @Body({ schema: PartialPostSchema }) body: PartialPostDto,
  ) {
    await this.postService.patchById(params.id, body)
  }

  @Delete('/:id')
  @Auth()
  async deletePost(@Param({ schema: EntityIdSchema }) params: EntityIdDto) {
    const { id } = params
    await this.postService.deletePost(id)
  }

  @Patch('/:id/publish')
  @Auth()
  async setPublishStatus(
    @Param({ schema: EntityIdSchema }) params: EntityIdDto,
    @Body({ schema: SetPostPublishStatusSchema }) body: SetPostPublishStatusDto,
  ) {
    await this.postService.updateById(params.id, {
      isPublished: body.isPublished,
    })
    return { success: true }
  }
}
