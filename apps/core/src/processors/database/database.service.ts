import { Injectable } from '@nestjs/common'

import { CollectionRefTypes } from '~/constants/db.constant'
import { NoteRepository } from '~/modules/note/note.repository'
import type { NoteRow } from '~/modules/note/note.types'
import { PageRepository } from '~/modules/page/page.repository'
import type { PageRow } from '~/modules/page/page.types'
import { PostRepository } from '~/modules/post/post.repository'
import type { PostRow } from '~/modules/post/post.types'
import { RecentlyRepository } from '~/modules/recently/recently.repository'
import type { RecentlyRow } from '~/modules/recently/recently.types'
import { isEntityIdString, parseEntityId } from '~/shared/id/entity-id'

export type RefArticleInfo = {
  id: string
  title: string
  type: CollectionRefTypes
}

export const buildRefArticleMap = (articles: {
  posts: Array<{ id: string; title: string }>
  notes: Array<{ id: string; title: string }>
  pages?: Array<{ id: string; title: string }>
}): Record<string, RefArticleInfo> => {
  const map: Record<string, RefArticleInfo> = {}
  for (const a of articles.posts) {
    map[a.id] = { id: a.id, title: a.title, type: CollectionRefTypes.Post }
  }
  for (const a of articles.notes) {
    map[a.id] = { id: a.id, title: a.title, type: CollectionRefTypes.Note }
  }
  for (const a of articles.pages ?? []) {
    map[a.id] = { id: a.id, title: a.title, type: CollectionRefTypes.Page }
  }
  return map
}

export type GlobalDocumentResult =
  | { document: PostRow; type: CollectionRefTypes.Post }
  | { document: NoteRow; type: CollectionRefTypes.Note }
  | { document: PageRow; type: CollectionRefTypes.Page }
  | { document: RecentlyRow; type: CollectionRefTypes.Recently }

@Injectable()
export class DatabaseService {
  constructor(
    private readonly postRepository: PostRepository,
    private readonly noteRepository: NoteRepository,
    private readonly pageRepository: PageRepository,
    private readonly recentlyRepository: RecentlyRepository,
  ) {}

  public async findGlobalById(
    id: string,
  ): Promise<GlobalDocumentResult | null> {
    parseEntityId(id)
    const doc = await Promise.all([
      this.postRepository.findById(id),
      this.noteRepository.findById(id),
      this.pageRepository.findById(id),
      this.recentlyRepository.findById(id),
    ])
    const index = doc.findIndex(Boolean)
    if (index === -1) return null
    return {
      document: doc[index]!,
      type: [
        CollectionRefTypes.Post,
        CollectionRefTypes.Note,
        CollectionRefTypes.Page,
        CollectionRefTypes.Recently,
      ][index],
    } as GlobalDocumentResult
  }

  public async findGlobalByIds(ids: string[]): Promise<IdsCollection> {
    const validIds = ids.filter(isEntityIdString)
    const [posts, notes, pages, recentlies] = await Promise.all([
      this.postRepository.findManyByIds(validIds),
      this.noteRepository.findManyByIds(validIds),
      this.pageRepository.findManyByIds(validIds),
      this.recentlyRepository.findManyByIds(validIds),
    ])
    return {
      posts,
      notes,
      pages,
      recentlies,
    }
  }

  public async findRefCandidates(
    search: string,
    size: number,
  ): Promise<GlobalDocumentResult[]> {
    const normalized = search.trim()
    let candidates: GlobalDocumentResult[]

    if (normalized) {
      const [articleIds, recentlies] = await Promise.all([
        this.findArticleIdsByTitle(normalized),
        this.recentlyRepository.findByContent(normalized, size),
      ])
      const collection = await this.findGlobalByIds(articleIds.slice(0, size))
      candidates = [
        ...collection.posts.map((document) => ({
          document,
          type: CollectionRefTypes.Post as const,
        })),
        ...collection.notes.map((document) => ({
          document,
          type: CollectionRefTypes.Note as const,
        })),
        ...collection.pages.map((document) => ({
          document,
          type: CollectionRefTypes.Page as const,
        })),
        ...recentlies.map((document) => ({
          document,
          type: CollectionRefTypes.Recently as const,
        })),
      ]
    } else {
      const [postPage, notes, pagePage, recentlies] = await Promise.all([
        this.postRepository.list({ page: 1, size }),
        this.noteRepository.findRecent(size, { metaOnly: true }),
        this.pageRepository.list(1, size),
        this.recentlyRepository.findRecent(size),
      ])
      candidates = [
        ...postPage.data.map((document) => ({
          document,
          type: CollectionRefTypes.Post as const,
        })),
        ...notes.map((document) => ({
          document,
          type: CollectionRefTypes.Note as const,
        })),
        ...pagePage.data.map((document) => ({
          document,
          type: CollectionRefTypes.Page as const,
        })),
        ...recentlies.map((document) => ({
          document,
          type: CollectionRefTypes.Recently as const,
        })),
      ]
    }

    return candidates
      .sort(
        (a, b) =>
          (b.document.createdAt?.getTime() ?? 0) -
          (a.document.createdAt?.getTime() ?? 0),
      )
      .slice(0, size)
  }

  public async getRefArticleMap(
    refIds: string[],
  ): Promise<Record<string, RefArticleInfo>> {
    const validIds = refIds.filter(isEntityIdString)
    if (validIds.length === 0) return {}
    const [posts, notes, pages] = await Promise.all([
      typeof this.postRepository.findTitlesByIds === 'function'
        ? this.postRepository.findTitlesByIds(validIds)
        : this.postRepository.findManyByIds(validIds),
      typeof this.noteRepository.findTitlesByIds === 'function'
        ? this.noteRepository.findTitlesByIds(validIds)
        : this.noteRepository.findManyByIds(validIds),
      typeof this.pageRepository.findTitlesByIds === 'function'
        ? this.pageRepository.findTitlesByIds(validIds)
        : this.pageRepository.findManyByIds(validIds),
    ])
    return buildRefArticleMap({ posts, notes, pages })
  }

  public findPostBySlug(slug: string) {
    return this.postRepository.findBySlug(slug)
  }

  public findNoteByNid(nid: number) {
    return this.noteRepository.findByNid(nid)
  }

  public findNoteByDateAndSlug(
    year: number,
    month: number,
    day: number,
    slug: string,
  ) {
    const start = new Date(Date.UTC(year, month - 1, day))
    const end = new Date(Date.UTC(year, month - 1, day + 1))
    return this.noteRepository.findOneByDateAndSlug(start, end, slug)
  }

  public async findArticleIdsByTitle(search: string): Promise<string[]> {
    const normalizedSearch = search.trim()
    if (!normalizedSearch) return []
    const [posts, notes, pages] = await Promise.all([
      this.postRepository.findIdsByTitle(normalizedSearch),
      this.noteRepository.findIdsByTitle(normalizedSearch),
      this.pageRepository.findIdsByTitle(normalizedSearch),
    ])
    return [...new Set([...posts, ...notes, ...pages])]
  }

  public async findAllArticlesForTranslation(): Promise<{
    posts: Array<{ id: string; title: string }>
    notes: Array<{ id: string; title: string }>
    pages: Array<{ id: string; title: string }>
  }> {
    const [posts, notes, pages] = await Promise.all([
      this.postRepository.findPublishedForSitemap(),
      this.noteRepository.findVisibleForSitemap(),
      this.pageRepository.findAll(),
    ])
    const pick = (rows: Array<{ id: string; title: string }>) =>
      rows.map(({ id, title }) => ({ id, title }))
    return { posts: pick(posts), notes: pick(notes), pages: pick(pages) }
  }

  /**
   * Visible posts + notes for AI features (summary / insights) that do not
   * apply to pages.
   */
  public async findAllArticlesForAIText(): Promise<{
    posts: Array<{ id: string; title: string }>
    notes: Array<{ id: string; title: string }>
  }> {
    const [posts, notes] = await Promise.all([
      this.postRepository.findPublishedForSitemap(),
      this.noteRepository.findVisibleForSitemap(),
    ])
    const pick = (rows: Array<{ id: string; title: string }>) =>
      rows.map(({ id, title }) => ({ id, title }))
    return { posts: pick(posts), notes: pick(notes) }
  }

  flatCollectionToMap(combinedCollection: IdsCollection) {
    const all = {} as Record<string, PostRow | NoteRow | PageRow | RecentlyRow>
    for (const collection of Object.values(combinedCollection)) {
      for (const item of collection) {
        all[item.id] = item
      }
    }
    return all
  }
}

type IdsCollection = {
  posts: PostRow[]
  notes: NoteRow[]
  pages: PageRow[]
  recentlies: RecentlyRow[]
}
