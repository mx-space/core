import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { stripUnsupportedSettings } from '~/modules/backup/pg-restore-sql'

const pg16Settings = new Set([
  'statement_timeout',
  'lock_timeout',
  'idle_in_transaction_session_timeout',
  'client_encoding',
  'standard_conforming_strings',
  'check_function_bodies',
  'xmloption',
  'client_min_messages',
  'row_security',
  'default_tablespace',
  'default_table_access_method',
])

const pg18Header = [
  'SET statement_timeout = 0;',
  'SET lock_timeout = 0;',
  'SET idle_in_transaction_session_timeout = 0;',
  'SET transaction_timeout = 0;',
  "SET client_encoding = 'UTF8';",
  'SET standard_conforming_strings = on;',
  "SELECT pg_catalog.set_config('search_path', '', false);",
  'SET check_function_bodies = false;',
  'SET xmloption = content;',
  'SET client_min_messages = warning;',
  'SET row_security = off;',
  '',
].join('\n')

describe('stripUnsupportedSettings', () => {
  let dir: string
  let sqlPath: string

  beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), 'pg-restore-sql-'))
    sqlPath = join(dir, 'restore.sql')
  })

  afterEach(async () => {
    await rm(dir, { recursive: true, force: true })
  })

  it('drops SET statements for parameters the target server does not know', async () => {
    await writeFile(
      sqlPath,
      `${pg18Header}CREATE TABLE public.t (id integer);\nSET default_table_access_method = heap;\n`,
    )

    const removed = await stripUnsupportedSettings(sqlPath, pg16Settings)

    const sql = await readFile(sqlPath, 'utf8')
    expect(removed).toEqual(['transaction_timeout'])
    expect(sql).not.toContain('transaction_timeout')
    expect(sql).toBe(
      `${pg18Header.replace('SET transaction_timeout = 0;\n', '')}CREATE TABLE public.t (id integer);\nSET default_table_access_method = heap;\n`,
    )
  })

  it('keeps COPY data rows and custom dotted parameters untouched', async () => {
    const body = [
      'SET my.custom_flag = on;',
      'COPY public.t (body) FROM stdin;',
      'SET transaction_timeout = 0;',
      'plain row\r',
      '\\.',
      'SET transaction_timeout = 0;',
    ].join('\n')
    await writeFile(sqlPath, body)

    const removed = await stripUnsupportedSettings(sqlPath, pg16Settings)

    expect(removed).toEqual(['transaction_timeout'])
    expect(await readFile(sqlPath, 'utf8')).toBe(
      [
        'SET my.custom_flag = on;',
        'COPY public.t (body) FROM stdin;',
        'SET transaction_timeout = 0;',
        'plain row\r',
        '\\.',
        '',
      ].join('\n'),
    )
  })

  it('leaves a file with only supported settings byte-identical', async () => {
    const sql = pg18Header.replace('SET transaction_timeout = 0;\n', '')
    await writeFile(sqlPath, sql)

    expect(await stripUnsupportedSettings(sqlPath, pg16Settings)).toEqual([])
    expect(await readFile(sqlPath, 'utf8')).toBe(sql)
  })
})
