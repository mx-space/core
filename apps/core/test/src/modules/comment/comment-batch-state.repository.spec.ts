import {
  createPgTestDatabase,
  type PgTestDatabase,
} from 'test/helper/pg-verify-url'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { CollectionRefTypes } from '~/constants/db.constant'
import { CommentState } from '~/modules/comment/comment.enum'
import { CommentRepository } from '~/modules/comment/comment.repository'
import { SnowflakeService } from '~/shared/id/snowflake.service'

describe('comment batch state changes', () => {
  let context: PgTestDatabase
  let repository: CommentRepository
  const snowflake = new SnowflakeService()

  beforeAll(async () => {
    context = await createPgTestDatabase('mx_comment_batch_state')
    repository = new CommentRepository(context.db as any, snowflake)
  }, 60000)
  afterAll(async () => {
    await context?.close()
  })

  async function seed(refId: string) {
    const make = (
      text: string,
      moderationStatus: string,
      mail = 'alice@x.dev',
    ) =>
      repository.create({
        author: mail,
        mail,
        moderationStatus,
        refId,
        refType: CollectionRefTypes.Post,
        text,
      } as any)
    return {
      approved: await make('approved', 'approved'),
      manual: await make('manual', 'manual'),
      other: await make('other author', 'approved', 'bob@x.dev'),
      pending: await make('pending', 'pending'),
      rejected: await make('rejected', 'rejected'),
    }
  }

  async function statusOf(id: string) {
    return (await repository.findById(id))?.moderationStatus
  }

  it('marking read by filter leaves held comments held', async () => {
    const refId = snowflake.nextId()
    const rows = await seed(refId)
    await repository.updateStateByFilter({ refId }, CommentState.Read)
    expect(await statusOf(rows.pending.id)).toBe('pending')
    expect(await statusOf(rows.manual.id)).toBe('manual')
    expect(await statusOf(rows.approved.id)).toBe('approved')
    expect(await statusOf(rows.rejected.id)).toBe('approved')
    expect((await repository.findById(rows.pending.id))?.state).toBe(
      CommentState.Read,
    )
  })

  it('marking junk still rejects held comments', async () => {
    const refId = snowflake.nextId()
    const rows = await seed(refId)
    await repository.updateStateByFilter({ refId }, CommentState.Junk)
    expect(await statusOf(rows.pending.id)).toBe('rejected')
  })

  it('updates exactly the rows the same filter lists', async () => {
    const refId = snowflake.nextId()
    await seed(refId)
    const filter = { author: 'alice@x.dev', refId }
    const listed = await repository.paginatedFind(filter, 1, 50)
    const changed = await repository.updateStateByFilter(
      filter,
      CommentState.Read,
    )
    expect(changed).toBe(listed.pagination.total)
    expect(listed.data.every((row) => row.mail === 'alice@x.dev')).toBe(true)
    expect(changed).toBe(4)
  })
})
