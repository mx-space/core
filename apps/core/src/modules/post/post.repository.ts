import { Inject, Injectable } from '@nestjs/common'
import {
  and,
  asc,
  desc,
  eq,
  getTableColumns,
  gte,
  ilike,
  inArray,
  lt,
  lte,
  type SQL,
  sql,
} from 'drizzle-orm'

import { PG_DB_TOKEN } from '~/constants/system.constant'
import { categories, postRelatedPosts, posts } from '~/database/schema'
import {
  BaseRepository,
  type PaginationResult,
  toEntityId,
} from '~/processors/database/base.repository'
import type { AppDatabase } from '~/processors/database/postgres.provider'
import { type EntityId, parseEntityId } from '~/shared/id/entity-id'
import { SnowflakeService } from '~/shared/id/snowflake.service'

import type {
  PostCreateInput,
  PostListByCategoryOptions,
  PostListParams,
  PostPatchInput,
  PostRelatedSummary,
  PostRow,
  PostTagCount,
} from './post.types'

type PostRowSource = Omit<typeof posts.$inferSelect, 'text' | 'content'> &
  Partial<Pick<typeof posts.$inferSelect, 'text' | 'content'>>

const mapBase = (row: PostRowSource): PostRow => ({
  id: toEntityId(row.id) as EntityId,
  title: row.title,
  slug: row.slug,
  text: row.text ?? '',
  content: row.content ?? null,
  contentFormat: row.contentFormat,
  summary: row.summary,
  images: row.images,
  meta: row.meta,
  tags: row.tags ?? [],
  modifiedAt: row.modifiedAt,
  categoryId: toEntityId(row.categoryId) as EntityId,
  copyright: row.copyright,
  isPublished: row.isPublished,
  isPremium: row.isPremium,
  readCount: row.readCount,
  likeCount: row.likeCount,
  pinAt: row.pinAt,
  pinOrder: row.pinOrder,
  createdAt: row.createdAt,
})

const postColumns = getTableColumns(posts)
const {
  text: _postText,
  content: _postContent,
  ...postMetaColumns
} = postColumns

const pinAtDescNullsLast = sql`${posts.pinAt} desc nulls last`

const yearRange = (year: number) => ({
  end: new Date(Date.UTC(year + 1, 0, 1)),
  start: new Date(Date.UTC(year, 0, 1)),
})

@Injectable()
export class PostRepository extends BaseRepository {
  constructor(
    @Inject(PG_DB_TOKEN) db: AppDatabase,
    private readonly snowflake: SnowflakeService,
  ) {
    super(db)
  }

  async findById(id: EntityId | string): Promise<PostRow | null> {
    const idBig = parseEntityId(id)
    const [row] = await this.db
      .select()
      .from(posts)
      .where(eq(posts.id, idBig))
      .limit(1)
    if (!row) return null
    const withCategory = await this.attachCategory(mapBase(row))
    const [withRelated] = await this.attachRelated([withCategory])
    return withRelated
  }

  async findBySlug(slug: string): Promise<PostRow | null> {
    const [row] = await this.db
      .select()
      .from(posts)
      .where(eq(posts.slug, slug))
      .limit(1)
    if (!row) return null
    const withCategory = await this.attachCategory(mapBase(row))
    const [withRelated] = await this.attachRelated([withCategory])
    return withRelated
  }

  async list(params: PostListParams = {}): Promise<PaginationResult<PostRow>> {
    const page = Math.max(1, params.page ?? 1)
    const size = Math.min(50, Math.max(1, params.size ?? 10))
    const offset = (page - 1) * size
    const filters: SQL[] = []
    if (params.categoryId) {
      filters.push(eq(posts.categoryId, parseEntityId(params.categoryId)))
    }
    if (params.categoryIds?.length) {
      filters.push(
        inArray(
          posts.categoryId,
          params.categoryIds.map((id) => parseEntityId(id)),
        ),
      )
    }
    if (params.publishedOnly) {
      filters.push(eq(posts.isPublished, true))
    }
    if (params.tag) {
      filters.push(sql`${posts.tags} @> array[${params.tag}]::text[]`)
    }
    if (params.year) {
      const { start, end } = yearRange(params.year)
      filters.push(gte(posts.createdAt, start), lt(posts.createdAt, end))
    }
    if (params.excludeAiWritten) {
      // aiGen preset 2 = "fully AI-written" (see web ai-gen.ts); jsonb @> matches
      // both the scalar form and membership in the disclosure array
      filters.push(
        sql`(${posts.meta} -> 'aiGen' is null or not (${posts.meta} -> 'aiGen' @> '2'::jsonb))`,
      )
    }
    const whereClause = filters.length > 0 ? and(...filters) : undefined
    const orderBy =
      params.sortBy === 'createdAt'
        ? params.sortOrder === 1
          ? asc(posts.createdAt)
          : desc(posts.createdAt)
        : params.sortBy === 'modifiedAt'
          ? params.sortOrder === 1
            ? asc(posts.modifiedAt)
            : desc(posts.modifiedAt)
          : params.sortBy === 'pinAt'
            ? params.sortOrder === 1
              ? asc(posts.pinAt)
              : pinAtDescNullsLast
            : null

    const selection = params.truncateText
      ? {
          ...postColumns,
          text: sql<string | null>`left(${posts.text}, ${params.truncateText})`,
          content: sql<
            string | null
          >`case when ${posts.isPremium} then ${posts.content} else null end`,
        }
      : postColumns
    const [rows, [{ count }]] = await Promise.all([
      this.db
        .select(selection)
        .from(posts)
        .where(whereClause)
        .orderBy(orderBy ?? pinAtDescNullsLast, desc(posts.createdAt))
        .limit(size)
        .offset(offset),
      this.db
        .select({ count: sql<number>`count(*)::int` })
        .from(posts)
        .where(whereClause),
    ])

    const dataWithCategory = await this.attachCategories(rows.map(mapBase))
    const data = await this.attachRelated(dataWithCategory)
    return {
      data,
      pagination: this.paginationOf(Number(count ?? 0), page, size),
    }
  }

  async create(input: PostCreateInput): Promise<PostRow> {
    const id = this.snowflake.nextId()
    const [row] = await this.db
      .insert(posts)
      .values({
        id,
        ...(input.createdAt ? { createdAt: input.createdAt } : {}),
        title: input.title,
        slug: input.slug,
        text: input.text ?? null,
        content: input.content ?? null,
        contentFormat: input.contentFormat,
        summary: input.summary ?? null,
        images: input.images ?? null,
        meta: input.meta ?? null,
        tags: input.tags ?? [],
        categoryId: parseEntityId(input.categoryId),
        copyright: input.copyright ?? true,
        isPublished: input.isPublished ?? true,
        isPremium: input.isPremium ?? false,
        pinAt: input.pinAt ?? null,
        pinOrder: input.pinOrder ?? null,
      })
      .returning()
    return this.attachCategory(mapBase(row))
  }

  async update(
    id: EntityId | string,
    patch: PostPatchInput,
  ): Promise<PostRow | null> {
    const idBig = parseEntityId(id)
    const update: Partial<typeof posts.$inferInsert> = {}
    if (patch.title !== undefined) update.title = patch.title
    if (patch.createdAt !== undefined) update.createdAt = patch.createdAt
    if (patch.slug !== undefined) update.slug = patch.slug
    if (patch.text !== undefined) update.text = patch.text
    if (patch.content !== undefined) update.content = patch.content
    if (patch.contentFormat !== undefined)
      update.contentFormat = patch.contentFormat
    if (patch.summary !== undefined) update.summary = patch.summary
    if (patch.images !== undefined) update.images = patch.images
    if (patch.meta !== undefined) update.meta = patch.meta
    if (patch.tags !== undefined) update.tags = patch.tags
    if (patch.categoryId !== undefined)
      update.categoryId = parseEntityId(patch.categoryId)
    if (patch.copyright !== undefined) update.copyright = patch.copyright
    if (patch.isPublished !== undefined) update.isPublished = patch.isPublished
    if (patch.isPremium !== undefined) update.isPremium = patch.isPremium
    if (patch.pinAt !== undefined) update.pinAt = patch.pinAt
    if (patch.pinOrder !== undefined) update.pinOrder = patch.pinOrder
    update.modifiedAt = patch.modifiedAt ?? new Date()
    const [row] = await this.db
      .update(posts)
      .set(update)
      .where(eq(posts.id, idBig))
      .returning()
    return row ? this.attachCategory(mapBase(row)) : null
  }

  async deleteById(id: EntityId | string): Promise<PostRow | null> {
    const idBig = parseEntityId(id)
    const [row] = await this.db
      .delete(posts)
      .where(eq(posts.id, idBig))
      .returning()
    return row ? mapBase(row) : null
  }

  async incrementRead(id: EntityId | string, by = 1): Promise<void> {
    const idBig = parseEntityId(id)
    await this.db
      .update(posts)
      .set({ readCount: sql`${posts.readCount} + ${by}` })
      .where(eq(posts.id, idBig))
  }

  async incrementLike(id: EntityId | string, by = 1): Promise<void> {
    const idBig = parseEntityId(id)
    await this.db
      .update(posts)
      .set({ likeCount: sql`${posts.likeCount} + ${by}` })
      .where(eq(posts.id, idBig))
  }

  async countByCategoryId(
    categoryId: EntityId | string,
    options: { publishedOnly?: boolean } = {},
  ): Promise<number> {
    const filters: SQL[] = [eq(posts.categoryId, parseEntityId(categoryId))]
    if (options.publishedOnly) filters.push(eq(posts.isPublished, true))
    const [row] = await this.db
      .select({ count: sql<number>`count(*)::int` })
      .from(posts)
      .where(and(...filters))
    return Number(row?.count ?? 0)
  }

  async count(): Promise<number> {
    const [row] = await this.db
      .select({ count: sql<number>`count(*)::int` })
      .from(posts)
    return Number(row?.count ?? 0)
  }

  async findRecent(
    size: number,
    options: { publishedOnly?: boolean; metaOnly?: boolean } = {},
  ): Promise<PostRow[]> {
    const where = options.publishedOnly
      ? eq(posts.isPublished, true)
      : undefined
    const rows = await this.db
      .select(options.metaOnly ? postMetaColumns : postColumns)
      .from(posts)
      .where(where)
      .orderBy(desc(posts.createdAt))
      .limit(Math.max(1, size))
    const withCategory = await this.attachCategories(rows.map(mapBase))
    return options.metaOnly ? withCategory : this.attachRelated(withCategory)
  }

  async listPremium(
    options: { publishedOnly?: boolean } = {},
  ): Promise<PostRow[]> {
    const filters: SQL[] = [eq(posts.isPremium, true)]
    if (options.publishedOnly) filters.push(eq(posts.isPublished, true))
    const rows = await this.db
      .select(postMetaColumns)
      .from(posts)
      .where(and(...filters))
      .orderBy(desc(posts.createdAt))
    return this.attachCategories(rows.map(mapBase))
  }

  async findManyByIds(ids: Array<EntityId | string>): Promise<PostRow[]> {
    if (ids.length === 0) return []
    const bigInts = ids.map((id) => parseEntityId(id))
    const rows = await this.db
      .select()
      .from(posts)
      .where(inArray(posts.id, bigInts))
    return this.attachCategories(rows.map(mapBase))
  }

  async findTitlesByIds(
    ids: Array<EntityId | string>,
  ): Promise<Array<{ id: EntityId; title: string }>> {
    if (ids.length === 0) return []
    const bigInts = ids.map((id) => parseEntityId(id))
    const rows = await this.db
      .select({ id: posts.id, title: posts.title })
      .from(posts)
      .where(inArray(posts.id, bigInts))
    return rows.map((row) => ({
      id: toEntityId(row.id) as EntityId,
      title: row.title,
    }))
  }

  async findIdsByTitle(search: string): Promise<EntityId[]> {
    const rows = await this.db
      .select({ id: posts.id })
      .from(posts)
      .where(ilike(posts.title, `%${search}%`))
    return rows.map((row) => toEntityId(row.id) as EntityId)
  }

  async aggregateAllTagCounts(
    options: { publishedOnly?: boolean } = {},
  ): Promise<PostTagCount[]> {
    const tagAlias = sql<string>`tag`
    const rows = await this.db
      .select({
        name: sql<string>`unnest(${posts.tags})`.as('tag'),
        count: sql<number>`count(*)::int`,
      })
      .from(posts)
      .where(options.publishedOnly ? eq(posts.isPublished, true) : undefined)
      .groupBy(tagAlias)
      .orderBy(sql`count(*) desc`, sql`tag asc`)
    return rows.map((row) => ({
      name: row.name,
      count: Number(row.count ?? 0),
    }))
  }

  async aggregateTagCountsByCategory(
    categoryId: EntityId | string,
    options: { publishedOnly?: boolean } = {},
  ): Promise<PostTagCount[]> {
    const filters: SQL[] = [eq(posts.categoryId, parseEntityId(categoryId))]
    if (options.publishedOnly) filters.push(eq(posts.isPublished, true))
    const tagAlias = sql<string>`tag`
    const rows = await this.db
      .select({
        name: sql<string>`unnest(${posts.tags})`.as('tag'),
        count: sql<number>`count(*)::int`,
      })
      .from(posts)
      .where(and(...filters))
      .groupBy(tagAlias)
      .orderBy(sql`count(*) desc`, sql`tag asc`)
    return rows.map((row) => ({
      name: row.name,
      count: Number(row.count ?? 0),
    }))
  }

  async findByTag(
    tag: string,
    options: {
      includeCategory?: boolean
      metaOnly?: boolean
      publishedOnly?: boolean
    } = {},
  ): Promise<PostRow[]> {
    const filters: SQL[] = [sql`${posts.tags} @> array[${tag}]::text[]`]
    if (options.publishedOnly) filters.push(eq(posts.isPublished, true))
    const rows = await this.db
      .select(options.metaOnly ? postMetaColumns : postColumns)
      .from(posts)
      .where(and(...filters))
      .orderBy(pinAtDescNullsLast, desc(posts.createdAt))

    const mapped = rows.map(mapBase)
    if (!options.includeCategory) return mapped
    return this.attachCategories(mapped)
  }

  async listByCategory(
    categoryId: EntityId | string,
    options: PostListByCategoryOptions = {},
  ): Promise<PostRow[]> {
    const filters: SQL[] = [eq(posts.categoryId, parseEntityId(categoryId))]
    if (options.publishedOnly) filters.push(eq(posts.isPublished, true))

    const query = this.db
      .select(options.metaOnly ? postMetaColumns : postColumns)
      .from(posts)
      .where(and(...filters))
      .orderBy(pinAtDescNullsLast, desc(posts.createdAt))

    const rows =
      options.limit === undefined
        ? await query
        : await query.limit(Math.max(1, options.limit))
    const mapped = rows.map(mapBase)
    if (options.includeCategory === false) return mapped
    return this.attachCategories(mapped)
  }

  async listByCategoryIds(
    categoryIds: ReadonlyArray<EntityId | string>,
    options: Omit<PostListByCategoryOptions, 'limit'> = {},
  ): Promise<Map<string, PostRow[]>> {
    const grouped = new Map<string, PostRow[]>()
    if (categoryIds.length === 0) return grouped

    const parsedIds = categoryIds.map((id) => parseEntityId(id))
    const filters: SQL[] = [inArray(posts.categoryId, parsedIds)]
    if (options.publishedOnly) filters.push(eq(posts.isPublished, true))

    const rows = await this.db
      .select(options.metaOnly ? postMetaColumns : postColumns)
      .from(posts)
      .where(and(...filters))
      .orderBy(pinAtDescNullsLast, desc(posts.createdAt))

    const mapped = rows.map(mapBase)
    const withCategory =
      options.includeCategory === false
        ? mapped
        : await this.attachCategories(mapped)

    for (const post of withCategory) {
      const key = String(post.categoryId)
      const bucket = grouped.get(key)
      if (bucket) bucket.push(post)
      else grouped.set(key, [post])
    }
    return grouped
  }

  async findByCategoryAndSlug(
    categoryId: EntityId | string,
    slug: string,
    options: { publishedOnly?: boolean } = {},
  ): Promise<PostRow | null> {
    const filters: SQL[] = [
      eq(posts.categoryId, parseEntityId(categoryId)),
      eq(posts.slug, slug),
    ]
    if (options.publishedOnly) filters.push(eq(posts.isPublished, true))
    const [row] = await this.db
      .select()
      .from(posts)
      .where(and(...filters))
      .limit(1)
    if (!row) return null
    const withCategory = await this.attachCategory(mapBase(row))
    const [withRelated] = await this.attachRelated([withCategory])
    return withRelated
  }

  async setImages(id: EntityId | string, images: unknown[]): Promise<void> {
    await this.update(id, { images })
  }

  async findAdjacent(
    direction: 'before' | 'after',
    pivotDate: Date,
    options: { publishedOnly?: boolean } = {},
  ): Promise<PostRow | null> {
    const filters: SQL[] = [
      direction === 'before'
        ? sql`${posts.createdAt} < ${pivotDate}`
        : sql`${posts.createdAt} > ${pivotDate}`,
    ]
    if (options.publishedOnly) {
      filters.push(eq(posts.isPublished, true))
    }
    const where = and(...filters)
    const [row] = await this.db
      .select()
      .from(posts)
      .where(where)
      .orderBy(direction === 'before' ? desc(posts.createdAt) : posts.createdAt)
      .limit(1)
    if (!row) return null
    return this.attachCategory(mapBase(row))
  }

  async findOldest(): Promise<PostRow | null> {
    const [row] = await this.db
      .select()
      .from(posts)
      .orderBy(posts.createdAt)
      .limit(1)
    return row ? this.attachCategory(mapBase(row)) : null
  }

  async findByCreatedWindow(
    pivotDate: Date,
    direction: 'before' | 'after',
    limit: number,
    options: { publishedOnly?: boolean } = {},
  ): Promise<PostRow[]> {
    const filters: SQL[] = [
      direction === 'before'
        ? sql`${posts.createdAt} < ${pivotDate}`
        : sql`${posts.createdAt} > ${pivotDate}`,
    ]
    if (options.publishedOnly) filters.push(eq(posts.isPublished, true))
    const rows = await this.db
      .select()
      .from(posts)
      .where(and(...filters))
      .orderBy(
        direction === 'before' ? desc(posts.createdAt) : asc(posts.createdAt),
      )
      .limit(Math.max(1, limit))
    return this.attachCategories(rows.map(mapBase))
  }

  async topTagsByCount(limit: number): Promise<PostTagCount[]> {
    const result = await this.db.execute<PostTagCount>(sql`
      select unnest(tags) as name, count(*)::int
      from posts
      where is_published = true
      group by name
      order by count desc, name asc
      limit ${Math.max(1, limit)}
    `)
    return result.rows.map((row) => ({
      name: row.name,
      count: Number(row.count ?? 0),
    }))
  }

  async findArchiveBuckets(): Promise<
    Array<{ year: number; month: number; count: number }>
  > {
    const rows = await this.db
      .select({
        year: sql<number>`extract(year from ${posts.createdAt})::int`,
        month: sql<number>`extract(month from ${posts.createdAt})::int`,
        count: sql<number>`count(*)::int`,
      })
      .from(posts)
      .groupBy(
        sql`extract(year from ${posts.createdAt})`,
        sql`extract(month from ${posts.createdAt})`,
      )
      .orderBy(
        sql`extract(year from ${posts.createdAt}) desc`,
        sql`extract(month from ${posts.createdAt}) desc`,
      )
    return rows.map((r) => ({
      year: Number(r.year),
      month: Number(r.month),
      count: Number(r.count ?? 0),
    }))
  }

  async aggregateReadAndLikeSums(): Promise<{
    totalReads: number
    totalLikes: number
  }> {
    const [row] = await this.db
      .select({
        totalReads: sql<number>`coalesce(sum(${posts.readCount}), 0)::int`,
        totalLikes: sql<number>`coalesce(sum(${posts.likeCount}), 0)::int`,
      })
      .from(posts)
    return {
      totalReads: Number(row?.totalReads ?? 0),
      totalLikes: Number(row?.totalLikes ?? 0),
    }
  }

  async findFirstPublishedAt(): Promise<Date | null> {
    const [row] = await this.db
      .select({ createdAt: posts.createdAt })
      .from(posts)
      .where(eq(posts.isPublished, true))
      .orderBy(asc(posts.createdAt))
      .limit(1)
    return row?.createdAt ?? null
  }

  async findOnThisDay(
    month: number,
    day: number,
    beforeYear: number,
    limit: number,
  ): Promise<
    Array<{
      id: EntityId
      title: string | null
      text: string | null
      createdAt: Date
    }>
  > {
    const rows = await this.db
      .select({
        id: posts.id,
        title: posts.title,
        text: posts.text,
        createdAt: posts.createdAt,
      })
      .from(posts)
      .where(
        and(
          eq(posts.isPublished, true),
          sql`extract(month from ${posts.createdAt})::int = ${month}`,
          sql`extract(day from ${posts.createdAt})::int = ${day}`,
          sql`extract(year from ${posts.createdAt})::int < ${beforeYear}`,
        ),
      )
      .orderBy(desc(posts.createdAt))
      .limit(limit)
    return rows.map((row) => ({
      id: toEntityId(row.id) as EntityId,
      title: row.title,
      text: row.text,
      createdAt: row.createdAt,
    }))
  }

  async countPublishedByDay(
    since: Date,
  ): Promise<Array<{ date: string; count: number }>> {
    const day = sql<string>`to_char(${posts.createdAt}, 'YYYY-MM-DD')`
    const rows = await this.db
      .select({ date: day, count: sql<number>`count(*)::int` })
      .from(posts)
      .where(and(eq(posts.isPublished, true), gte(posts.createdAt, since)))
      .groupBy(day)
    return rows.map((row) => ({
      date: row.date,
      count: Number(row.count ?? 0),
    }))
  }

  async findTopByReadCount(limit: number): Promise<PostRow[]> {
    const rows = await this.db
      .select()
      .from(posts)
      .where(eq(posts.isPublished, true))
      .orderBy(desc(posts.readCount), desc(posts.createdAt))
      .limit(Math.max(1, limit))
    return this.attachCategories(rows.map(mapBase))
  }

  async aggregateMonthlyTrend(options: {
    from: Date
    to: Date
    publishedOnly?: boolean
  }): Promise<Array<{ date: string; count: number }>> {
    const filters: SQL[] = [
      gte(posts.createdAt, options.from),
      lte(posts.createdAt, options.to),
    ]
    if (options.publishedOnly) filters.push(eq(posts.isPublished, true))
    const monthExpr = sql<string>`to_char(${posts.createdAt}, 'YYYY-MM')`
    const rows = await this.db
      .select({
        date: monthExpr,
        count: sql<number>`count(*)::int`,
      })
      .from(posts)
      .where(and(...filters))
      .groupBy(monthExpr)
      .orderBy(asc(monthExpr))
    return rows.map((r) => ({ date: r.date, count: Number(r.count ?? 0) }))
  }

  async aggregatePublishedByCategory(): Promise<
    Array<{ categoryId: string; count: number }>
  > {
    const rows = await this.db
      .select({
        categoryId: posts.categoryId,
        count: sql<number>`count(*)::int`,
      })
      .from(posts)
      .where(eq(posts.isPublished, true))
      .groupBy(posts.categoryId)
      .orderBy(desc(sql`count(*)`))
    return rows.map((r) => ({
      categoryId: toEntityId(r.categoryId) as string,
      count: Number(r.count ?? 0),
    }))
  }

  async sumTextLength(): Promise<number> {
    const [row] = await this.db
      .select({
        total: sql<number>`coalesce(sum(char_length(coalesce(${posts.text}, ''))), 0)::bigint`,
      })
      .from(posts)
    return Number(row?.total ?? 0)
  }

  async findPublishedForSitemap(): Promise<PostRow[]> {
    const rows = await this.db
      .select(postMetaColumns)
      .from(posts)
      .where(eq(posts.isPublished, true))
      .orderBy(desc(posts.createdAt))
    return this.attachCategories(rows.map(mapBase))
  }

  async findByYearForTimeline(options: {
    year?: number
    sort: 'asc' | 'desc'
    publishedOnly?: boolean
  }): Promise<PostRow[]> {
    const filters: SQL[] = []
    if (options.publishedOnly) filters.push(eq(posts.isPublished, true))
    if (options.year !== undefined) {
      const { start, end } = yearRange(options.year)
      filters.push(gte(posts.createdAt, start), lt(posts.createdAt, end))
    }
    const orderBy =
      options.sort === 'asc' ? asc(posts.createdAt) : desc(posts.createdAt)
    const rows = await this.db
      .select(postMetaColumns)
      .from(posts)
      .where(filters.length ? and(...filters) : undefined)
      .orderBy(orderBy)
    return this.attachCategories(rows.map(mapBase))
  }

  async setRelatedPosts(
    postId: EntityId | string,
    relatedIds: Array<EntityId | string>,
  ): Promise<void> {
    const idBig = parseEntityId(postId)
    const relatedBigInts = relatedIds.map((r) => parseEntityId(r))
    await this.db.transaction(async (tx) => {
      await tx
        .delete(postRelatedPosts)
        .where(eq(postRelatedPosts.postId, idBig))
      if (relatedBigInts.length === 0) return
      await tx.insert(postRelatedPosts).values(
        relatedBigInts.map((relatedPostId, position) => ({
          postId: idBig,
          relatedPostId,
          position,
        })),
      )
    })
  }

  async getRelatedPosts(postId: EntityId | string): Promise<PostRow[]> {
    const idBig = parseEntityId(postId)
    const links = await this.db
      .select({ relatedPostId: postRelatedPosts.relatedPostId })
      .from(postRelatedPosts)
      .where(eq(postRelatedPosts.postId, idBig))
      .orderBy(postRelatedPosts.position)
    if (links.length === 0) return []
    const ids = links.map((l) => l.relatedPostId)
    const rows = await this.db
      .select()
      .from(posts)
      .where(inArray(posts.id, ids))
    return this.attachCategories(rows.map(mapBase))
  }

  private async attachCategory(row: PostRow): Promise<PostRow> {
    const [withCategory] = await this.attachCategories([row])
    return withCategory
  }

  private async attachCategories(rows: PostRow[]): Promise<PostRow[]> {
    if (rows.length === 0) return rows

    const categoryIds = [
      ...new Set(rows.map((row) => parseEntityId(row.categoryId))),
    ]
    const categoryRows = await this.db
      .select()
      .from(categories)
      .where(inArray(categories.id, categoryIds))
    const categoryById = new Map(
      categoryRows.map((cat) => [
        cat.id.toString(),
        {
          id: toEntityId(cat.id) as EntityId,
          name: cat.name,
          slug: cat.slug,
          type: cat.type,
        },
      ]),
    )

    for (const row of rows) {
      row.category = categoryById.get(parseEntityId(row.categoryId).toString())
    }
    return rows
  }

  private async attachRelated(rows: PostRow[]): Promise<PostRow[]> {
    if (rows.length === 0) return rows
    const postIds = rows.map((row) => parseEntityId(row.id))
    const links = await this.db
      .select({
        postId: postRelatedPosts.postId,
        relatedPostId: postRelatedPosts.relatedPostId,
        position: postRelatedPosts.position,
      })
      .from(postRelatedPosts)
      .where(inArray(postRelatedPosts.postId, postIds))
      .orderBy(postRelatedPosts.position)

    if (links.length === 0) {
      for (const row of rows) row.related = []
      return rows
    }

    const relatedIds = [...new Set(links.map((link) => link.relatedPostId))]
    const relatedRows = await this.db
      .select({
        id: posts.id,
        title: posts.title,
        slug: posts.slug,
        summary: posts.summary,
        categoryId: posts.categoryId,
        createdAt: posts.createdAt,
        modifiedAt: posts.modifiedAt,
      })
      .from(posts)
      .where(inArray(posts.id, relatedIds))

    const categoryIds = [...new Set(relatedRows.map((row) => row.categoryId))]
    const categoryRows = categoryIds.length
      ? await this.db
          .select()
          .from(categories)
          .where(inArray(categories.id, categoryIds))
      : []
    const categoryById = new Map(
      categoryRows.map((cat) => [
        cat.id.toString(),
        {
          id: toEntityId(cat.id) as EntityId,
          name: cat.name,
          slug: cat.slug,
          type: cat.type,
        },
      ]),
    )

    const summaryById = new Map<string, PostRelatedSummary>(
      relatedRows.map((row) => [
        row.id.toString(),
        {
          id: toEntityId(row.id) as EntityId,
          title: row.title,
          slug: row.slug,
          summary: row.summary,
          categoryId: toEntityId(row.categoryId) as EntityId,
          category: categoryById.get(row.categoryId.toString()),
          createdAt: row.createdAt,
          modifiedAt: row.modifiedAt,
        },
      ]),
    )

    const groupedByPost = new Map<string, PostRelatedSummary[]>()
    for (const link of links) {
      const summary = summaryById.get(link.relatedPostId.toString())
      if (!summary) continue
      const key = link.postId.toString()
      const list = groupedByPost.get(key) ?? []
      list.push(summary)
      groupedByPost.set(key, list)
    }

    for (const row of rows) {
      row.related = groupedByPost.get(row.id.toString()) ?? []
    }
    return rows
  }
}
