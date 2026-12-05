import { Inject, Injectable } from '@nestjs/common'
import { and, eq, inArray, sql } from 'drizzle-orm'

import { PG_DB_TOKEN } from '~/constants/system.constant'
import { pollVoteOptions, pollVotes } from '~/database/schema'
import {
  BaseRepository,
  toEntityId,
} from '~/processors/database/base.repository'
import type { AppDatabase } from '~/processors/database/postgres.provider'
import { type EntityId, parseEntityId } from '~/shared/id/entity-id'
import { SnowflakeService } from '~/shared/id/snowflake.service'

import type { PollVoteRow } from './poll-vote.types'

@Injectable()
export class PollVoteRepository extends BaseRepository {
  constructor(
    @Inject(PG_DB_TOKEN) db: AppDatabase,
    private readonly snowflake: SnowflakeService,
  ) {
    super(db)
  }

  async hasVoted(pollId: string, fingerprint: string): Promise<boolean> {
    const [row] = await this.db
      .select({ id: pollVotes.id })
      .from(pollVotes)
      .where(
        and(
          eq(pollVotes.pollId, pollId),
          eq(pollVotes.voterFingerprint, fingerprint),
        )!,
      )
      .limit(1)
    return Boolean(row)
  }

  async findByPollAndFingerprint(
    pollId: string,
    fingerprint: string,
  ): Promise<PollVoteRow | null> {
    const [row] = await this.db
      .select()
      .from(pollVotes)
      .where(
        and(
          eq(pollVotes.pollId, pollId),
          eq(pollVotes.voterFingerprint, fingerprint),
        )!,
      )
      .limit(1)
    if (!row) return null
    const id = toEntityId(row.id) as EntityId
    return {
      id,
      pollId: row.pollId,
      voterFingerprint: row.voterFingerprint,
      optionIds: await this.listOptionsForVote(id),
      createdAt: row.createdAt,
    }
  }

  async castVote(input: {
    pollId: string
    voterFingerprint: string
    optionIds: string[]
  }): Promise<PollVoteRow> {
    const id = this.snowflake.nextId()
    return this.db.transaction(async (tx) => {
      const [vote] = await tx
        .insert(pollVotes)
        .values({
          id,
          pollId: input.pollId,
          voterFingerprint: input.voterFingerprint,
        })
        .returning()
      if (input.optionIds.length > 0) {
        await tx.insert(pollVoteOptions).values(
          input.optionIds.map((optionId) => ({
            voteId: id,
            optionId,
          })),
        )
      }
      return {
        id: toEntityId(vote.id) as EntityId,
        pollId: vote.pollId,
        voterFingerprint: vote.voterFingerprint,
        optionIds: input.optionIds,
        createdAt: vote.createdAt,
      }
    })
  }

  async tally(
    pollId: string,
  ): Promise<Array<{ optionId: string; count: number }>> {
    const rows = await this.db
      .select({
        optionId: pollVoteOptions.optionId,
        count: sql<number>`count(*)::int`,
      })
      .from(pollVoteOptions)
      .innerJoin(pollVotes, eq(pollVotes.id, pollVoteOptions.voteId))
      .where(eq(pollVotes.pollId, pollId))
      .groupBy(pollVoteOptions.optionId)
      .orderBy(sql`count(*) desc`)
    return rows.map((r) => ({
      optionId: r.optionId,
      count: Number(r.count ?? 0),
    }))
  }

  async countForPoll(pollId: string): Promise<number> {
    const [row] = await this.db
      .select({ count: sql<number>`count(*)::int` })
      .from(pollVotes)
      .where(eq(pollVotes.pollId, pollId))
    return Number(row?.count ?? 0)
  }

  async findByPollsAndFingerprint(
    pollIds: string[],
    fingerprint: string,
  ): Promise<Map<string, PollVoteRow>> {
    const uniqueIds = [...new Set(pollIds)]
    const result = new Map<string, PollVoteRow>()
    if (uniqueIds.length === 0) return result

    const rows = await this.db
      .select()
      .from(pollVotes)
      .where(
        and(
          inArray(pollVotes.pollId, uniqueIds),
          eq(pollVotes.voterFingerprint, fingerprint),
        )!,
      )
    if (rows.length === 0) return result

    const voteIds = rows.map((r) => r.id)
    const optionRows = await this.db
      .select({
        voteId: pollVoteOptions.voteId,
        optionId: pollVoteOptions.optionId,
      })
      .from(pollVoteOptions)
      .where(inArray(pollVoteOptions.voteId, voteIds))

    const optionsByVote = new Map<string, string[]>()
    for (const opt of optionRows) {
      const list = optionsByVote.get(opt.voteId) ?? []
      list.push(opt.optionId)
      optionsByVote.set(opt.voteId, list)
    }

    for (const row of rows) {
      const id = toEntityId(row.id) as EntityId
      result.set(row.pollId, {
        id,
        pollId: row.pollId,
        voterFingerprint: row.voterFingerprint,
        optionIds: optionsByVote.get(row.id) ?? [],
        createdAt: row.createdAt,
      })
    }
    return result
  }

  async tallyMany(
    pollIds: string[],
  ): Promise<Map<string, Array<{ optionId: string; count: number }>>> {
    const uniqueIds = [...new Set(pollIds)]
    const result = new Map<string, Array<{ optionId: string; count: number }>>()
    if (uniqueIds.length === 0) return result

    const rows = await this.db
      .select({
        pollId: pollVotes.pollId,
        optionId: pollVoteOptions.optionId,
        count: sql<number>`count(*)::int`,
      })
      .from(pollVoteOptions)
      .innerJoin(pollVotes, eq(pollVotes.id, pollVoteOptions.voteId))
      .where(inArray(pollVotes.pollId, uniqueIds))
      .groupBy(pollVotes.pollId, pollVoteOptions.optionId)
      .orderBy(sql`count(*) desc`)

    for (const r of rows) {
      const list = result.get(r.pollId) ?? []
      list.push({ optionId: r.optionId, count: Number(r.count ?? 0) })
      result.set(r.pollId, list)
    }
    return result
  }

  async countForPolls(pollIds: string[]): Promise<Map<string, number>> {
    const uniqueIds = [...new Set(pollIds)]
    const result = new Map<string, number>()
    if (uniqueIds.length === 0) return result

    const rows = await this.db
      .select({
        pollId: pollVotes.pollId,
        count: sql<number>`count(*)::int`,
      })
      .from(pollVotes)
      .where(inArray(pollVotes.pollId, uniqueIds))
      .groupBy(pollVotes.pollId)

    for (const r of rows) {
      result.set(r.pollId, Number(r.count ?? 0))
    }
    return result
  }

  async listOptionsForVote(voteId: EntityId | string): Promise<string[]> {
    const idBig = parseEntityId(voteId)
    const rows = await this.db
      .select({ optionId: pollVoteOptions.optionId })
      .from(pollVoteOptions)
      .where(eq(pollVoteOptions.voteId, idBig))
    return rows.map((r) => r.optionId)
  }

  async deleteByFingerprint(fingerprint: string): Promise<number> {
    const deleted = await this.db
      .delete(pollVotes)
      .where(eq(pollVotes.voterFingerprint, fingerprint))
      .returning({ id: pollVotes.id })
    return deleted.length
  }
}
