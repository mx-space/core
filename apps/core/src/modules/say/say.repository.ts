import { Inject, Injectable } from '@nestjs/common'
import { desc, eq } from 'drizzle-orm'

import { PG_DB_TOKEN } from '~/constants/system.constant'
import { says } from '~/database/schema'
import {
  BaseRepository,
  type PaginationResult,
  toEntityId,
} from '~/processors/database/base.repository'
import type { AppDatabase } from '~/processors/database/postgres.provider'
import { type EntityId, parseEntityId } from '~/shared/id/entity-id'
import { SnowflakeService } from '~/shared/id/snowflake.service'

import type { SayCreateInput, SayPatchInput, SayRow } from './say.types'

const mapRow = (row: typeof says.$inferSelect): SayRow => ({
  id: toEntityId(row.id) as EntityId,
  text: row.text,
  source: row.source,
  author: row.author,
  createdAt: row.createdAt,
})

@Injectable()
export class SayRepository extends BaseRepository {
  constructor(
    @Inject(PG_DB_TOKEN) db: AppDatabase,
    private readonly snowflake: SnowflakeService,
  ) {
    super(db)
  }

  async list(page = 1, size = 10): Promise<PaginationResult<SayRow>> {
    return this.paginateTable(says, {
      page,
      size,
      orderBy: desc(says.createdAt),
      mapRow,
    })
  }

  async findRecent(size: number): Promise<SayRow[]> {
    size = Math.min(50, Math.max(1, size))
    const rows = await this.db
      .select()
      .from(says)
      .orderBy(desc(says.createdAt))
      .limit(size)
    return rows.map(mapRow)
  }

  async findAll(): Promise<SayRow[]> {
    const rows = await this.db.select().from(says).orderBy(desc(says.createdAt))
    return rows.map(mapRow)
  }

  async findById(id: EntityId | string): Promise<SayRow | null> {
    return this.findRowById(says, says.id, id, mapRow)
  }

  async create(input: SayCreateInput): Promise<SayRow> {
    const id = this.snowflake.nextId()
    const [row] = await this.db
      .insert(says)
      .values({
        id,
        text: input.text,
        source: input.source ?? null,
        author: input.author ?? null,
      })
      .returning()
    return mapRow(row)
  }

  async update(
    id: EntityId | string,
    patch: SayPatchInput,
  ): Promise<SayRow | null> {
    const idBig = parseEntityId(id)
    const update: Partial<typeof says.$inferInsert> = {}
    if (patch.text !== undefined) update.text = patch.text
    if (patch.source !== undefined) update.source = patch.source
    if (patch.author !== undefined) update.author = patch.author
    const [row] = await this.db
      .update(says)
      .set(update)
      .where(eq(says.id, idBig))
      .returning()
    return row ? mapRow(row) : null
  }

  async deleteById(id: EntityId | string): Promise<SayRow | null> {
    return this.deleteRowById(says, says.id, id, mapRow)
  }

  async count(): Promise<number> {
    return this.countRows(says)
  }
}
