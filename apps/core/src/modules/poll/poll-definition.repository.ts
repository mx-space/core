import { Inject, Injectable } from '@nestjs/common'
import type { SQL, SQLWrapper } from 'drizzle-orm'
import { sql } from 'drizzle-orm'

import { PG_DB_TOKEN } from '~/constants/system.constant'
import { notes, pages, posts } from '~/database/schema'
import { BaseRepository } from '~/processors/database/base.repository'
import type { AppDatabase } from '~/processors/database/postgres.provider'

import type {
  PollContentCandidate,
  PollDefinition,
} from './poll-definition.types'
import { extractPollDefinitions } from './poll-definition.util'

@Injectable()
export class PollDefinitionRepository extends BaseRepository {
  constructor(@Inject(PG_DB_TOKEN) db: AppDatabase) {
    super(db)
  }

  async findByPollId(pollId: string): Promise<PollDefinition | null> {
    const map = await this.findByPollIds([pollId])
    return map.get(pollId) ?? null
  }

  async findByPollIds(pollIds: string[]): Promise<Map<string, PollDefinition>> {
    const uniqueIds = [...new Set(pollIds)]
    const result = new Map<string, PollDefinition>()
    if (uniqueIds.length === 0) return result

    const wanted = new Set(uniqueIds)
    const candidates = await this.findVisibleContentCandidates(uniqueIds)

    for (const candidate of candidates) {
      for (const poll of extractPollDefinitions(candidate)) {
        if (wanted.has(poll.pollId) && !result.has(poll.pollId)) {
          result.set(poll.pollId, poll)
        }
      }
      if (result.size === wanted.size) break
    }

    return result
  }

  private buildPollIdPredicate(
    contentColumn: SQLWrapper,
    pollIds: string[],
  ): SQL {
    const predicates = pollIds.map((pollId) => {
      const pattern = `%${pollId}%`
      return sql`${contentColumn} like ${pattern}`
    })

    return sql`(${sql.join(predicates, sql` or `)})`
  }

  private async findVisibleContentCandidates(
    pollIds: string[],
  ): Promise<PollContentCandidate[]> {
    if (pollIds.length === 0) return []

    const now = new Date()
    const [postRows, noteRows, pageRows] = await Promise.all([
      this.db
        .select({
          content: posts.content,
          contentFormat: posts.contentFormat,
        })
        .from(posts)
        .where(
          sql`${posts.isPublished} = true and ${this.buildPollIdPredicate(
            posts.content,
            pollIds,
          )}`,
        ),
      this.db
        .select({
          content: notes.content,
          contentFormat: notes.contentFormat,
        })
        .from(notes)
        .where(
          sql`${notes.isPublished} = true
            and (${notes.publicAt} is null or ${notes.publicAt} <= ${now})
            and (${notes.password} is null or ${notes.password} = '')
            and ${this.buildPollIdPredicate(notes.content, pollIds)}`,
        ),
      this.db
        .select({
          content: pages.content,
          contentFormat: pages.contentFormat,
        })
        .from(pages)
        .where(this.buildPollIdPredicate(pages.content, pollIds)),
    ])

    return [...postRows, ...noteRows, ...pageRows]
  }
}
