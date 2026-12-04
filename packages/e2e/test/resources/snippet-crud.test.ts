import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { createE2EBackend, type E2EBackend } from '../../src/helpers/e2e-app'
import { getPayload, parseEnvelope, runMxs } from '../../src/helpers/mxs'
import { seedOwnerAndWriteProfile } from '../../src/helpers/seed-auth'
import { makeTmpHome, type TmpHome } from '../../src/helpers/tmp-home'

describe('mxs snippet CRUD against real core', () => {
  let backend: E2EBackend
  let tmpHome: TmpHome

  beforeAll(async () => {
    backend = await createE2EBackend()
    tmpHome = makeTmpHome()
    await seedOwnerAndWriteProfile(backend, {
      profile: 'snippet-crud',
      tmpHome: tmpHome.path,
    })
  }, 90_000)

  afterAll(async () => {
    tmpHome?.cleanup()
    await backend?.stop()
  })

  const env = () => backend.backendEnv(tmpHome.path)

  it('keeps string wildcard parameters through both public function entrypoints', async () => {
    const name = `native-params-${Date.now()}`
    const created = await runMxs(['--json', 'snippet', 'put', `root/${name}`, '--type', 'function', '--method', 'GET', '--enable', '--raw', 'export default async function handler(context) { return context.req.params }'], env())
    expect(created.code, created.stderr || created.stdout).toBe(0)
    const direct = await fetch(`${backend.siteUrl}/fn/root/${name}/a/b`)
    expect(direct.status).toBe(200)
    expect(await direct.json()).toEqual({ reference: 'root', name, '*': 'a/b' })
    const alias = await fetch(`${backend.siteUrl}/s/root/${name}/a/b`)
    expect(alias.status).toBe(200)
    expect(await alias.json()).toEqual({ '*': `root/${name}/a/b` })
  })

  it('puts, lists, gets, overwrites, and deletes a text snippet', async () => {
    const path = `root/e2e-snippet-${Date.now()}.txt`

    const created = await runMxs(
      [
        '--json',
        'snippet',
        'put',
        path,
        '--type',
        'text',
        '--raw',
        'hello e2e snippet',
      ],
      env(),
    )
    expect(created.code, created.stderr || created.stdout).toBe(0)

    const listed = await runMxs(
      ['--json', 'snippet', 'ls', 'root', '--recursive'],
      env(),
    )
    expect(listed.code, listed.stderr || listed.stdout).toBe(0)
    const listEnvelope = parseEnvelope(listed.stdout)
    const inner = getPayload(listEnvelope.data) as
      | { objects?: Array<{ path?: string }> }
      | undefined
    const paths = (inner?.objects ?? []).map((obj) => obj.path)
    expect(paths).toContain(path)

    const got = await runMxs(['--json', 'snippet', 'get', path], env())
    expect(got.code, got.stderr || got.stdout).toBe(0)
    expect(getPayload(parseEnvelope(got.stdout).data)).toMatchObject({
      path,
    })

    const updated = await runMxs(
      [
        '--json',
        'snippet',
        'put',
        path,
        '--type',
        'text',
        '--raw',
        'updated snippet content',
      ],
      env(),
    )
    expect(updated.code, updated.stderr || updated.stdout).toBe(0)

    const revised = await runMxs(['--json', 'snippet', 'get', path], env())
    expect(revised.code, revised.stderr || revised.stdout).toBe(0)
    expect(getPayload(parseEnvelope(revised.stdout).data)).toMatchObject({
      raw: 'updated snippet content',
    })

    const deleted = await runMxs(
      ['--json', 'snippet', 'rm', path, '--force'],
      env(),
    )
    expect(deleted.code, deleted.stderr || deleted.stdout).toBe(0)
  }, 90_000)
})
