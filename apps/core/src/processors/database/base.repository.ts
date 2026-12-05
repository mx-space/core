import { Inject } from '@nestjs/common'
import { eq, type SQL, sql } from 'drizzle-orm'
import type { PgColumn, PgTable } from 'drizzle-orm/pg-core'

import { PG_DB_TOKEN } from '~/constants/system.constant'
import {
  type EntityId,
  parseEntityId,
  serializeEntityId,
} from '~/shared/id/entity-id'

import type { AppDatabase } from './postgres.provider'

export interface PaginationParams {
  page?: number
  size?: number
}

export interface PaginationResult<T> {
  data: T[]
  pagination: {
    currentPage: number
    totalPage: number
    total: number
    size: number
    hasNextPage: boolean
    hasPrevPage: boolean
  }
}

/**
 * Validate a Snowflake text ID coming out of drizzle before it crosses the
 * repository boundary.
 */
export function toEntityId(
  value: EntityId | string | null | undefined,
): EntityId | null {
  if (value === null || value === undefined) return null
  return serializeEntityId(value)
}

/**
 * Validate an incoming string/EntityId before using it in PostgreSQL queries.
 * The database stores Snowflake IDs as text, not bigint.
 */
export function toDbId(value: EntityId | string): EntityId {
  return parseEntityId(value)
}

export function toDbIdOrNull(
  value: EntityId | string | null | undefined,
): EntityId | null {
  if (value === null || value === undefined) return null
  return parseEntityId(value)
}

export function paginationOf(
  total: number,
  page: number,
  size: number,
): PaginationResult<never>['pagination'] {
  const totalPage = Math.max(1, Math.ceil(total / size))
  return {
    currentPage: page,
    totalPage,
    total,
    size,
    hasNextPage: page < totalPage,
    hasPrevPage: page > 1,
  }
}

/**
 * Common base for PostgreSQL-backed repositories. Subclasses receive the
 * shared drizzle handle through DI and use the helpers above to validate
 * Snowflake text IDs at every method boundary.
 */
export abstract class BaseRepository {
  constructor(@Inject(PG_DB_TOKEN) protected readonly db: AppDatabase) {}

  protected toDbId = toDbId
  protected toDbIdOrNull = toDbIdOrNull
  protected toEntityId = toEntityId

  protected paginationOf = paginationOf

  protected async countRows(table: PgTable, where?: SQL): Promise<number> {
    const query = this.db
      .select({ count: sql<number>`count(*)::int` })
      .from(table)
    const [row] = await (where ? query.where(where) : query)
    return Number(row?.count ?? 0)
  }

  protected async findOneRow<TTable extends PgTable, TMapped>(
    table: TTable,
    where: SQL,
    mapRow: (row: TTable['$inferSelect']) => TMapped,
  ): Promise<TMapped | null> {
    const [row] = await this.db
      .select()
      .from(table as PgTable)
      .where(where)
      .limit(1)
    return row ? mapRow(row as TTable['$inferSelect']) : null
  }

  protected async findRowById<TTable extends PgTable, TMapped>(
    table: TTable,
    idColumn: PgColumn,
    id: EntityId | string,
    mapRow: (row: TTable['$inferSelect']) => TMapped,
  ): Promise<TMapped | null> {
    return this.findOneRow(table, eq(idColumn, parseEntityId(id)), mapRow)
  }

  protected async deleteRowById<TTable extends PgTable, TMapped>(
    table: TTable,
    idColumn: PgColumn,
    id: EntityId | string,
    mapRow: (row: TTable['$inferSelect']) => TMapped,
  ): Promise<TMapped | null> {
    const [row] = await this.db
      .delete(table)
      .where(eq(idColumn, parseEntityId(id)))
      .returning()
    return row ? mapRow(row as TTable['$inferSelect']) : null
  }

  protected async paginateTable<TTable extends PgTable, TMapped>(
    table: TTable,
    options: {
      page?: number
      size?: number
      maxSize?: number
      where?: SQL
      orderBy: SQL | PgColumn | Array<SQL | PgColumn>
      mapRow: (row: TTable['$inferSelect']) => TMapped
    },
  ): Promise<PaginationResult<TMapped>> {
    const page = Math.max(1, options.page ?? 1)
    const maxSize = options.maxSize ?? 50
    const size = Math.min(maxSize, Math.max(1, options.size ?? 10))
    const offset = (page - 1) * size
    const orderCols = Array.isArray(options.orderBy)
      ? options.orderBy
      : [options.orderBy]
    const selectQuery = this.db.select().from(table as PgTable)
    const filteredQuery = options.where
      ? selectQuery.where(options.where)
      : selectQuery
    const [rows, total] = await Promise.all([
      filteredQuery
        .orderBy(...orderCols)
        .limit(size)
        .offset(offset),
      this.countRows(table, options.where),
    ])
    return {
      data: rows.map((row) => options.mapRow(row as TTable['$inferSelect'])),
      pagination: this.paginationOf(total, page, size),
    }
  }
}
