// @ts-nocheck
import { beforeAll, beforeEach } from 'vitest'

import { registerJSONGlobal } from '~/global/json.global'

beforeAll(() => {
  global.isDev = true
  global.cwd = process.cwd()
  global.consola = console

  registerJSONGlobal()
})

beforeEach(() => {
  global.isDev = true
  global.cwd = process.cwd()
  global.consola = console
})
