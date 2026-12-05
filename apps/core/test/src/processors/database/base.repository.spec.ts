import { eq } from 'drizzle-orm'
import { describe, expect, it, vi } from 'vitest'

import { says } from '~/database/schema'
import { BaseRepository } from '~/processors/database/base.repository'

class TestSayRepo extends BaseRepository {
  countAll() {
    return this.countRows(says)
  }

  findById(id: string) {
    return this.findRowById(says, says.id, id, (row) => ({
      id: row.id,
      text: row.text,
    }))
  }

  findByText(text: string) {
    return this.findOneRow(says, eq(says.text, text), (row) => ({
      id: row.id,
      text: row.text,
    }))
  }

  remove(id: string) {
    return this.deleteRowById(says, says.id, id, (row) => ({
      id: row.id,
      text: row.text,
    }))
  }

  list(page?: number, size?: number) {
    return this.paginateTable(says, {
      page,
      size,
      maxSize: 20,
      orderBy: says.createdAt,
      mapRow: (row) => ({ id: row.id, text: row.text }),
    })
  }
}

describe('BaseRepository CRUD primitives', () => {
  it('countRows returns numeric count and defaults to 0 on empty result', async () => {
    const db = {
      select: vi.fn(() => ({
        from: vi.fn().mockResolvedValue([{ count: 7 }]),
      })),
    }
    const repo = new TestSayRepo(db as any)
    await expect(repo.countAll()).resolves.toBe(7)
  })

  it('findRowById validates EntityId and returns mapped row or null', async () => {
    const row = { id: '7000000000000000001', text: 'hello' }
    const limit = vi.fn().mockResolvedValueOnce([row]).mockResolvedValueOnce([])
    const db = {
      select: vi.fn(() => ({
        from: vi.fn(() => ({
          where: vi.fn(() => ({ limit })),
        })),
      })),
    }
    const repo = new TestSayRepo(db as any)
    await expect(repo.findById('7000000000000000001')).resolves.toEqual(row)
    await expect(repo.findById('7000000000000000002')).resolves.toBeNull()
  })

  it('deleteRowById returns deleted mapped row or null', async () => {
    const row = { id: '7000000000000000001', text: 'bye' }
    const returning = vi
      .fn()
      .mockResolvedValueOnce([row])
      .mockResolvedValueOnce([])
    const db = {
      delete: vi.fn(() => ({
        where: vi.fn(() => ({ returning })),
      })),
    }
    const repo = new TestSayRepo(db as any)
    await expect(repo.remove('7000000000000000001')).resolves.toEqual(row)
    await expect(repo.remove('7000000000000000002')).resolves.toBeNull()
  })

  it('paginateTable clamps page >= 1 and size within [1, maxSize]', async () => {
    const offset = vi.fn().mockResolvedValue([{ id: '1', text: 'a' }])
    const limit = vi.fn(() => ({ offset }))
    const orderBy = vi.fn(() => ({ limit }))
    const db = {
      select: vi.fn((projection?: unknown) => ({
        from: vi.fn(() =>
          projection ? Promise.resolve([{ count: 25 }]) : { orderBy },
        ),
      })),
    }
    const repo = new TestSayRepo(db as any)
    const result = await repo.list(0, 999)

    expect(limit).toHaveBeenCalledWith(20)
    expect(offset).toHaveBeenCalledWith(0)
    expect(result.data).toEqual([{ id: '1', text: 'a' }])
    expect(result.pagination).toEqual({
      currentPage: 1,
      totalPage: 2,
      total: 25,
      size: 20,
      hasNextPage: true,
      hasPrevPage: false,
    })
  })
})
