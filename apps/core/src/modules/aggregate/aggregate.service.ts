import { forwardRef, Inject, Injectable } from '@nestjs/common'
import { OnEvent } from '@nestjs/event-emitter'
import dayjs from 'dayjs'
import utc from 'dayjs/plugin/utc.js'

import { CacheKeys, RedisKeys } from '~/constants/cache.constant'
import { CollectionRefTypes } from '~/constants/db.constant'
import { EventBusEvents } from '~/constants/event-bus.constant'
import {
  CATEGORY_SERVICE_TOKEN,
  POST_SERVICE_TOKEN,
} from '~/constants/injection.constant'
import { WebEventsGateway } from '~/processors/gateway/web/events.gateway'
import { UrlBuilderService } from '~/processors/helper/helper.url-builder.service'
import { getPublicPreview } from '~/processors/helper/lexical-truncate.util'
import { RedisService } from '~/processors/redis/redis.service'
import { getRedisKey } from '~/utils/redis.util'
import { getShortDate } from '~/utils/time.util'

import { AnalyzeService } from '../analyze/analyze.service'
import type { CategoryService } from '../category/category.service'
import { CommentState } from '../comment/comment.enum'
import { CommentService } from '../comment/comment.service'
import { ConfigsService } from '../configs/configs.service'
import { LinkService } from '../link/link.service'
import { LinkState } from '../link/link.types'
import { NoteService } from '../note/note.service'
import { OwnerService } from '../owner/owner.service'
import { PageService } from '../page/page.service'
import type { PostService } from '../post/post.service'
import { RecentlyService } from '../recently/recently.service'
import { SayService } from '../say/say.service'
import type {
  DeskSummary,
  HeatmapDay,
  OnThisDayEntry,
  RSSProps,
} from './aggregate.interface'
import { ReadAndLikeCountDocumentType, TimelineType } from './aggregate.schema'

dayjs.extend(utc)

const omitArticleBody = <T extends { text?: unknown; content?: unknown }>(
  row: T,
): Omit<T, 'text' | 'content'> => {
  const { text, content, ...rest } = row
  return rest
}

@Injectable()
export class AggregateService {
  constructor(
    @Inject(POST_SERVICE_TOKEN)
    private readonly postService: PostService,
    @Inject(forwardRef(() => NoteService))
    private readonly noteService: NoteService,
    @Inject(CATEGORY_SERVICE_TOKEN)
    private readonly categoryService: CategoryService,
    @Inject(forwardRef(() => PageService))
    private readonly pageService: PageService,
    @Inject(forwardRef(() => SayService))
    private readonly sayService: SayService,
    @Inject(forwardRef(() => CommentService))
    private readonly commentService: CommentService,
    @Inject(forwardRef(() => LinkService))
    private readonly linkService: LinkService,
    @Inject(forwardRef(() => RecentlyService))
    private readonly recentlyService: RecentlyService,
    @Inject(forwardRef(() => OwnerService))
    private readonly ownerService: OwnerService,
    private readonly configs: ConfigsService,
    private readonly redisService: RedisService,
    private readonly analyzeService: AnalyzeService,
    private readonly webGateway: WebEventsGateway,
    private readonly urlBuilder: UrlBuilderService,
  ) {}

  getAllCategory() {
    return this.categoryService.findAllCategory()
  }

  getAllPages() {
    return this.pageService.findAll()
  }

  async topActivity(size = 6, isAuthenticated = false) {
    const [notes, posts, says, recently] = await Promise.all([
      this.noteService.findRecent(size, {
        visibleOnly: !isAuthenticated,
        metaOnly: true,
      }),
      this.postService.findRecent(size, {
        publishedOnly: !isAuthenticated,
        metaOnly: true,
      }),
      this.sayService.findRecent(size),
      this.recentlyService.findRecent(size),
    ])
    // The homepage renders only titles/metadata — keep `text`/`content`
    // bodies out of this response or the SSR payload balloons by 100s of KB.
    return {
      notes: notes.map(omitArticleBody),
      posts: posts.map(omitArticleBody),
      says,
      recently,
    }
  }

  async getLatest(limit = 5, types?: TimelineType[], combined = false) {
    const shouldFetchPosts = !types || types.includes(TimelineType.Post)
    const shouldFetchNotes = !types || types.includes(TimelineType.Note)
    const [posts, notes] = await Promise.all([
      shouldFetchPosts
        ? this.postService.findRecent(limit, { publishedOnly: true })
        : undefined,
      shouldFetchNotes
        ? this.noteService.findRecent(limit, { visibleOnly: true })
        : undefined,
    ])
    const publicPosts = posts?.map((post) => ({
      ...post,
      ...getPublicPreview(post),
    }))
    if (combined) {
      return [
        ...(publicPosts ?? []).map((item) => ({ ...item, type: 'post' })),
        ...(notes ?? []).map((item) => ({ ...item, type: 'note' })),
      ]
        .sort(
          (a, b) =>
            new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
        )
        .slice(0, limit)
    }
    return {
      ...(publicPosts ? { posts: publicPosts } : {}),
      ...(notes ? { notes } : {}),
    }
  }

  async getTimeline(
    year: number | undefined,
    type: TimelineType | undefined,
    sortBy: 1 | -1 = 1,
  ) {
    const includePosts = type === undefined || type === TimelineType.Post
    const includeNotes = type === undefined || type === TimelineType.Note
    const sort: 'asc' | 'desc' = sortBy === 1 ? 'asc' : 'desc'
    // Year filter is pushed into SQL — old in-memory filter after a
    // 100-row LIMIT silently dropped older years. See repository
    // `findByYearForTimeline`.
    const [posts, notes] = await Promise.all([
      includePosts
        ? this.postService.repository.findByYearForTimeline({
            year,
            sort,
            publishedOnly: true,
          })
        : [],
      includeNotes
        ? this.noteService.repository.findByYearForTimeline({
            year,
            sort,
            visibleOnly: true,
          })
        : [],
    ])
    return {
      posts: posts.map(omitArticleBody),
      notes: notes.map(omitArticleBody),
    }
  }

  async getSiteMapContent(): Promise<
    Array<{ url: string; published_at: Date | null }>
  > {
    const baseUrl =
      (await this.configs.get('url')).webUrl?.replace(/\/$/, '') ?? ''
    // Full table scans on purpose — sitemaps must be exhaustive.
    const [pages, posts, notes] = await Promise.all([
      this.pageService.findAll(),
      this.postService.repository.findPublishedForSitemap(),
      this.noteService.repository.findVisibleForSitemap(),
    ])
    const pickPublishedAt = (doc: {
      modifiedAt?: Date | null
      createdAt?: Date | null
    }) => doc.modifiedAt ?? doc.createdAt ?? null
    const pageEntries = pages.map((p) => ({
      url: `${baseUrl}${this.urlBuilder.build(p as any)}`,
      published_at: pickPublishedAt(p),
    }))
    const postEntries = posts.map((p) => ({
      url: `${baseUrl}${this.urlBuilder.build(p as any)}`,
      published_at: pickPublishedAt(p),
    }))
    const noteEntries = notes.map((n) => ({
      url: `${baseUrl}${this.urlBuilder.build(n as any)}`,
      published_at: pickPublishedAt(n),
    }))
    return [...pageEntries, ...postEntries, ...noteEntries].sort((a, b) => {
      const left = a.published_at?.getTime() ?? 0
      const right = b.published_at?.getTime() ?? 0
      return right - left
    })
  }

  async buildRssStructure(): Promise<RSSProps> {
    const [owner, seo, urlConfig, latest] = await Promise.all([
      this.ownerService.getOwner(),
      this.configs.get('seo'),
      this.configs.get('url'),
      this.getLatest(10, undefined, true),
    ])
    const baseURL = urlConfig.webUrl?.replace(/\/$/, '') ?? ''
    const items = latest as Array<Record<string, any>>
    return {
      title: seo.title || owner.name || 'Mix Space',
      url: urlConfig.webUrl ?? '',
      author: owner.name || '',
      description: seo.description || '',
      data: items.map((item) => ({
        created: item.createdAt ?? null,
        modified: item.modifiedAt ?? null,
        link: baseURL + this.urlBuilder.build(item as any),
        title: item.title ?? '',
        text: item.text ?? '',
        id: item.id,
        images: item.images ?? [],
        contentFormat: item.contentFormat,
        content: item.content ?? undefined,
        type:
          item.type === 'post'
            ? CollectionRefTypes.Post
            : CollectionRefTypes.Note,
        categoryName: item.category?.name,
      })),
    }
  }

  async getRSSFeedContent() {
    return this.getLatest(10, undefined, true)
  }

  async getCounts() {
    const redisClient = this.redisService.getClient()
    const dateFormat = getShortDate(new Date())

    const countComments = async () => {
      if (typeof this.commentService.countVisibleSummary === 'function') {
        return this.commentService.countVisibleSummary()
      }
      const [rootRead, rootUnread, allRead, allUnread] = await Promise.all([
        this.commentService.countByState(CommentState.Read, true),
        this.commentService.countByState(CommentState.Unread, true),
        this.commentService.countByState(CommentState.Read),
        this.commentService.countByState(CommentState.Unread),
      ])
      return {
        rootVisible: rootRead + rootUnread,
        allVisible: allRead + allUnread,
        unreadVisible: allUnread,
      }
    }

    const [
      posts,
      notes,
      pages,
      says,
      commentSummary,
      links,
      linkApply,
      categories,
      recently,
      online,
    ] = await Promise.all([
      this.postService.count(),
      this.noteService.count(),
      this.pageService.repository.count(),
      this.sayService.count(),
      // Root-thread and total visible counts: parity with old `comments` and
      // `allComments` (excluding spam=2 and deleted rows) in one FILTER scan.
      countComments(),
      // `links` historically counted approved entries; `linkApply` counted
      // pending audit. The PG cutover silently flipped both — restored here.
      this.linkService.countByState(LinkState.Pass),
      this.linkService.countByState(LinkState.Audit),
      this.categoryService.repository.countAll(),
      this.recentlyService.count(),
      this.webGateway.getCurrentClientCount().catch(() => 0),
    ])

    const [todayMaxOnline, todayOnlineTotal] = await Promise.all([
      redisClient.hget(getRedisKey(RedisKeys.MaxOnlineCount), dateFormat),
      redisClient.hget(
        getRedisKey(RedisKeys.MaxOnlineCount, 'total'),
        dateFormat,
      ),
    ])

    return {
      posts,
      notes,
      pages,
      says,
      comments: commentSummary.rootVisible,
      allComments: commentSummary.allVisible,
      unreadComments: commentSummary.unreadVisible,
      links,
      linkApply,
      categories,
      recently,
      online,
      todayMaxOnline: todayMaxOnline ?? '0',
      todayOnlineTotal: todayOnlineTotal ?? '0',
    }
  }

  async getDesk(): Promise<DeskSummary> {
    const [
      unreadCommentCount,
      unreadCommentRows,
      linkApplicationCount,
      linkApplicationPage,
      scheduledNotes,
    ] = await Promise.all([
      this.commentService.countByState(CommentState.Unread),
      this.commentService.findRecent(1, { state: CommentState.Unread }),
      this.linkService.countByState(LinkState.Audit),
      this.linkService.list(1, 1, LinkState.Audit),
      this.noteService.repository.findScheduled(5),
    ])

    const [latestUnreadComment] =
      await this.commentService.attachRef(unreadCommentRows)
    const latestLinkApplication = linkApplicationPage.data[0]

    return {
      unreadComments: {
        count: unreadCommentCount,
        latest: latestUnreadComment
          ? {
              id: String(latestUnreadComment.id),
              author: latestUnreadComment.author ?? '',
              text: latestUnreadComment.text,
              refTitle: latestUnreadComment.ref?.title ?? null,
            }
          : null,
      },
      linkApplications: {
        count: linkApplicationCount,
        latest: latestLinkApplication
          ? {
              id: String(latestLinkApplication.id),
              name: latestLinkApplication.name,
              url: latestLinkApplication.url,
            }
          : null,
      },
      scheduledNotes: scheduledNotes.map((note) => ({
        id: String(note.id),
        nid: note.nid,
        title: note.title,
        publicAt: note.publicAt.toISOString(),
      })),
    }
  }

  async getOnThisDay(): Promise<OnThisDayEntry[]> {
    const now = new Date()
    const month = now.getMonth() + 1
    const day = now.getDate()
    const year = now.getFullYear()
    const limit = 5
    const [posts, notes] = await Promise.all([
      this.postService.repository.findOnThisDay(month, day, year, limit),
      this.noteService.repository.findOnThisDay(month, day, year, limit),
    ])
    const entries = [
      ...posts.map((row) => ({ ...row, type: 'post' as const })),
      ...notes.map((row) => ({ ...row, type: 'note' as const })),
    ]
    entries.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
    return entries.slice(0, limit).map((entry) => ({
      id: String(entry.id),
      type: entry.type,
      title: entry.title,
      created: entry.createdAt.toISOString(),
      excerpt: (entry.text ?? '').slice(0, 80),
    }))
  }

  async getPublishHeatmap(): Promise<HeatmapDay[]> {
    const since = new Date()
    since.setDate(since.getDate() - 365)
    const [postDays, noteDays] = await Promise.all([
      this.postService.repository.countPublishedByDay(since),
      this.noteService.repository.countPublishedByDay(since),
    ])
    const merged = new Map<string, HeatmapDay>()
    const bump = (date: string, key: 'notes' | 'posts', count: number) => {
      const day = merged.get(date) ?? { date, count: 0, posts: 0, notes: 0 }
      day[key] += count
      day.count += count
      merged.set(date, day)
    }
    for (const { date, count } of postDays) bump(date, 'posts', count)
    for (const { date, count } of noteDays) bump(date, 'notes', count)
    return [...merged.values()].sort((a, b) => a.date.localeCompare(b.date))
  }

  async getAllReadAndLikeCount(type: ReadAndLikeCountDocumentType) {
    switch (type) {
      case ReadAndLikeCountDocumentType.Post: {
        return this.postService.repository.aggregateReadAndLikeSums()
      }
      case ReadAndLikeCountDocumentType.Note: {
        return this.noteService.repository.aggregateReadAndLikeSums()
      }
      default: {
        const [postSums, noteSums] = await Promise.all([
          this.postService.repository.aggregateReadAndLikeSums(),
          this.noteService.repository.aggregateReadAndLikeSums(),
        ])
        return {
          totalLikes: postSums.totalLikes + noteSums.totalLikes,
          totalReads: postSums.totalReads + noteSums.totalReads,
        }
      }
    }
  }

  async getAllSiteWordsCount() {
    const [postSum, noteSum, pageSum] = await Promise.all([
      this.postService.repository.sumTextLength(),
      this.noteService.repository.sumTextLength(),
      this.pageService.repository.sumTextLength(),
    ])
    return postSum + noteSum + pageSum
  }

  async getSiteInfo() {
    const [postCount, noteCount, totalWordCount, firstPost, firstNote] =
      await Promise.all([
        this.postService.count(),
        this.noteService.count(),
        this.getAllSiteWordsCount(),
        this.postService.repository.findFirstPublishedAt(),
        this.noteService.repository.findFirstCreatedAtVisible(),
      ])
    let firstPublishDate: Date | null
    if (firstPost && firstNote) {
      firstPublishDate = firstPost < firstNote ? firstPost : firstNote
    } else {
      firstPublishDate = firstPost ?? firstNote ?? null
    }
    return {
      postCount,
      noteCount,
      totalWordCount,
      firstPublishDate: firstPublishDate?.toISOString() ?? null,
    }
  }

  async getCategoryDistribution() {
    const [buckets, categories] = await Promise.all([
      this.postService.repository.aggregatePublishedByCategory(),
      this.categoryService.findAllCategory(),
    ])
    const categoryById = new Map(categories.map((c) => [c.id.toString(), c]))
    return buckets.flatMap((bucket) => {
      const cat = categoryById.get(bucket.categoryId.toString())
      if (!cat) return []
      return [
        {
          id: bucket.categoryId,
          name: cat.name,
          slug: cat.slug,
          count: bucket.count,
        },
      ]
    })
  }

  async getTagCloud() {
    // Old shape was `[{tag, count}]`; SDK / dashboard `TagCloudItem` matches.
    // Repository returns `{name, count}` for shared tag aggregation, so
    // rename the key here.
    const tags = await this.postService.repository.topTagsByCount(20)
    return tags.map((t) => ({ tag: t.name, count: t.count }))
  }

  async getPublicationTrend() {
    const now = new Date()
    const from = dayjs.utc().subtract(12, 'months').startOf('month').toDate()
    const [posts, notes] = await Promise.all([
      this.postService.repository.aggregateMonthlyTrend({
        from,
        to: now,
        publishedOnly: true,
      }),
      this.noteService.repository.aggregateMonthlyTrend({
        from,
        to: now,
        visibleOnly: true,
      }),
    ])
    const byDate = new Map<string, { posts: number; notes: number }>()
    for (const item of posts) {
      byDate.set(item.date, { posts: item.count, notes: 0 })
    }
    for (const item of notes) {
      const existing = byDate.get(item.date) ?? { posts: 0, notes: 0 }
      byDate.set(item.date, { ...existing, notes: item.count })
    }
    return [...byDate.entries()]
      .map(([date, counts]) => ({ date, ...counts }))
      .sort((a, b) => a.date.localeCompare(b.date))
  }

  async getTopArticles() {
    // Top 10 articles by `read_count desc` — old shape "most-read", not
    // "most-recent". The PG cutover silently swapped the ordering.
    const posts = await this.postService.repository.findTopByReadCount(10)
    return posts.map((post) => ({
      id: post.id,
      title: post.title,
      slug: post.slug,
      reads: post.readCount ?? 0,
      likes: post.likeCount ?? 0,
      category: post.category
        ? { name: post.category.name, slug: post.category.slug }
        : null,
    }))
  }

  async getCommentActivity() {
    const now = new Date()
    const from = new Date(now)
    from.setDate(from.getDate() - 30)
    from.setHours(0, 0, 0, 0)
    return this.commentService.repository.aggregateDailyActivity({
      from,
      to: now,
      states: [CommentState.Read, CommentState.Unread],
    })
  }

  async getTrafficSource() {
    return this.analyzeService.getUaTrafficDistribution()
  }

  @OnEvent(EventBusEvents.CleanAggregateCache)
  async cleanCache() {
    await Promise.all([
      this.redisService.getClient().del(CacheKeys.RSS, CacheKeys.RSSXml),
      this.redisService.deleteKeysByPattern(`${CacheKeys.Aggregate}*`),
    ])
  }
}
