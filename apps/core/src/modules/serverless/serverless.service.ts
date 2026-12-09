import fs, { mkdir, stat } from 'node:fs/promises'
import path from 'node:path'

import type * as t from '@babel/types'
import type { OnModuleDestroy, OnModuleInit } from '@nestjs/common'
import {
  Injectable,
  InternalServerErrorException,
  Logger,
} from '@nestjs/common'
import { isPlainObject } from 'es-toolkit/compat'
import qs from 'qs'

import { AppErrorCode, createAppException } from '~/common/errors'
import {
  EventScope,
  SERVERLESS_EVENT_PREFIX,
} from '~/constants/business-event.constant'
import { RedisKeys } from '~/constants/cache.constant'
import { DATA_DIR, NODE_REQUIRE_PATH } from '~/constants/path.constant'
import { isDev, isTest } from '~/global/env.global'
import { AssetService } from '~/processors/helper/helper.asset.service'
import { EventManagerService } from '~/processors/helper/helper.event.service'
import { RedisService } from '~/processors/redis/redis.service'
import { EncryptUtil } from '~/utils/encrypt.util'
import { getRedisKey } from '~/utils/redis.util'
import type { SandboxResult } from '~/utils/sandbox'
import { SandboxService } from '~/utils/sandbox'
import { safePathJoin } from '~/utils/tool.util'

import { ConfigsService } from '../configs/configs.service'
import { OwnerRepository } from '../owner/owner.repository'
import { ReaderRepository } from '../reader/reader.repository'
import { SnippetRepository } from '../snippet/snippet.repository'
import { SnippetType } from '../snippet/snippet.schema'
import type { SnippetRow } from '../snippet/snippet.types'
import type {
  BuiltInFunctionObject,
  FunctionContextRequest,
  FunctionContextResponse,
} from './function.types'
import { allBuiltInSnippetPack as builtInSnippets } from './pack'
import {
  ServerlessLogRepository,
  ServerlessStorageRepository,
} from './serverless.repository'
import { getCompileTypeScriptBabelOptions } from './serverless.util'

type ScopeContext = {
  req: FunctionContextRequest
  res: FunctionContextResponse
  hasAdminAccess: boolean
}

const splitSnippetPath = (raw: string): { reference: string; name: string } => {
  const path = raw.replaceAll(/^\/+|\/+$/g, '')
  const slash = path.indexOf('/')
  if (slash < 0) return { reference: '', name: path }
  return { reference: path.slice(0, slash), name: path.slice(slash + 1) }
}

const joinSnippetPath = (reference: string, name: string): string => {
  if (!reference) return name
  return `${reference}/${name}`
}

@Injectable()
export class ServerlessService implements OnModuleInit, OnModuleDestroy {
  private readonly logger: Logger
  private readonly sandboxService: SandboxService

  constructor(
    private readonly snippetRepository: SnippetRepository,
    private readonly storageRepository: ServerlessStorageRepository,
    private readonly logRepository: ServerlessLogRepository,
    private readonly assetService: AssetService,

    private readonly redisService: RedisService,
    private readonly configService: ConfigsService,
    private readonly readerRepository: ReaderRepository,
    private readonly ownerRepository: OwnerRepository,

    private readonly eventService: EventManagerService,
  ) {
    this.logger = new Logger(ServerlessService.name)
    this.sandboxService = this.createSandboxService()
  }

  async onModuleDestroy() {
    await this.sandboxService.shutdown()
  }

  private createSandboxService(): SandboxService {
    return new SandboxService({
      maxWorkers: 4,
      defaultTimeout: 30000,
      requireBasePath: NODE_REQUIRE_PATH,
      bridgeHandlers: {
        'storage.cache.get': (key: string) => this.mockStorageCache.get(key),
        'storage.cache.set': (key: string, value: unknown, ttl?: number) =>
          this.mockStorageCache.set(
            key,
            value as object | string,
            ttl?.toString(),
          ),
        'storage.cache.del': async (key: string) => {
          await this.mockStorageCache.del(key)
        },
        'storage.db.get': (namespace: string, key: string) =>
          this.mockDb(namespace).get(key),
        'storage.db.find': (namespace: string, condition: unknown) =>
          this.mockDb(namespace).find(condition as KV),
        'storage.db.set': (namespace: string, key: string, value: unknown) =>
          this.mockDb(namespace).set(key, value),
        'storage.db.insert': (namespace: string, key: string, value: unknown) =>
          this.mockDb(namespace).insert(key, value),
        'storage.db.update': (namespace: string, key: string, value: unknown) =>
          this.mockDb(namespace).update(key, value),
        'storage.db.del': (namespace: string, key: string) =>
          this.mockDb(namespace).del(key),
        getOwner: () => this.mockGetOwner(),
        'config.get': (key: string) => this.configService.get(key as any),
        broadcast: (type: string, data: unknown) => {
          this.eventService.broadcast(
            `${SERVERLESS_EVENT_PREFIX}${type}`,
            data,
            {
              scope: EventScope.TO_VISITOR_ADMIN,
            },
          )
        },
        writeAsset: async (path: string, data: unknown, options?: unknown) => {
          await this.assetService.writeUserCustomAsset(
            safePathJoin(path),
            data as Parameters<typeof fs.writeFile>[1],
            options as Parameters<typeof fs.writeFile>[2],
          )
        },
        readAsset: (path: string, options?: unknown) =>
          this.assetService.getAsset(
            safePathJoin(path),
            options as Parameters<typeof fs.readFile>[1],
          ),
      },
    })
  }

  async onModuleInit() {
    this.initNodeRequirePath().catch(() => {})
    if (isTest) {
      await this.pourBuiltInFunctions()
    } else {
      void this.pourBuiltInFunctions().catch((error) => {
        this.logger.error('Failed to pour built-in functions', error)
      })
    }
  }

  private async initNodeRequirePath() {
    await mkdir(NODE_REQUIRE_PATH, { recursive: true })
    const pkgPath = path.join(DATA_DIR, 'package.json')

    let isPackageFileExist = false
    try {
      await stat(pkgPath)
      isPackageFileExist = true
    } catch {
      // file does not exist, leave as false
    }

    if (!isPackageFileExist) {
      await fs.writeFile(pkgPath, JSON.stringify({ name: 'modules' }, null, 2))
    }
  }

  public get repository() {
    return this.snippetRepository
  }

  private mockStorageCache = Object.freeze({
    get: async (key: string) => {
      const client = this.redisService.getClient()
      const val = await client.get(
        getRedisKey(RedisKeys.ServerlessStorage, key),
      )
      if (!val) return null
      return JSON.safeParse(val)
    },
    set: async (key: string, value: object | string, ttl?: string) => {
      const client = this.redisService.getClient()
      const cacheKey = getRedisKey(RedisKeys.ServerlessStorage, key)
      await client.set(cacheKey, JSON.stringify(value))
      await client.expire(cacheKey, ttl || 60 * 60 * 24 * 7)
    },
    del: async (key: string) => {
      const client = this.redisService.getClient()
      return client.hdel(getRedisKey(RedisKeys.ServerlessStorage), key)
    },
  })
  private async mockGetOwner() {
    const reader = await this.readerRepository.findOwner()
    if (!reader) return null

    const profile = await this.ownerRepository.findByReaderId(reader.id)
    return {
      id: reader.id,
      username: reader.username ?? reader.handle ?? '',
      name:
        reader.name ??
        reader.displayUsername ??
        reader.username ??
        reader.handle ??
        'owner',
      introduce: profile?.introduce ?? undefined,
      mail: profile?.mail ?? reader.email ?? undefined,
      url: profile?.url ?? undefined,
      lastLoginTime: profile?.lastLoginTime ?? undefined,
      lastLoginIp: profile?.lastLoginIp ?? undefined,
      socialIds: profile?.socialIds ?? undefined,
      role: 'owner',
      email: reader.email ?? undefined,
      image: reader.image ?? undefined,
      handle: reader.handle ?? undefined,
      displayUsername: reader.displayUsername ?? undefined,
      createdAt: reader.createdAt ?? profile?.createdAt,
    }
  }

  private mockDb(namespace: string) {
    const storageRepository = this.storageRepository
    const checkRecordIsExist = async (key: string) => {
      return (await storageRepository.get(namespace, key)) !== null
    }

    const updateKey = async (key: string, value: any) => {
      if (!(await checkRecordIsExist(key))) {
        throw new InternalServerErrorException('key not exist')
      }

      return storageRepository.upsert(namespace, key, value)
    }

    return {
      async get(key: string) {
        return storageRepository.get(namespace, key)
      },
      async find(condition: KV) {
        if (typeof condition !== 'object') {
          throw new InternalServerErrorException('condition must be object')
        }

        const entries = await storageRepository.listNamespace(namespace)
        return entries
          .filter((entry) =>
            Object.entries(condition).every(
              ([key, value]) => (entry.value as any)?.[key] === value,
            ),
          )
          .map((entry) => ({
            id: entry.id,
            key: entry.key,
            value: entry.value,
          }))
      },
      async set(key: string, value: any) {
        if (typeof key !== 'string') {
          throw new InternalServerErrorException('key must be string')
        }

        if (await checkRecordIsExist(key)) {
          return updateKey(key, value)
        }

        return storageRepository.upsert(namespace, key, value)
      },
      async insert(key: string, value: any) {
        if (await checkRecordIsExist(key)) {
          throw new InternalServerErrorException('key already exists')
        }

        return storageRepository.upsert(namespace, key, value)
      },
      update: updateKey,
      del(key: string) {
        return storageRepository.delete(namespace, key)
      },
    } as const
  }

  async injectContextIntoServerlessFunctionAndCall(
    model: SnippetRow,
    context: ScopeContext,
  ): Promise<any> {
    const { raw: functionString } = model
    const scope = model.path
    const { reference: modelReference, name: modelName } = splitSnippetPath(
      model.path,
    )

    let compiledCode = model.compiledCode ?? undefined
    if (!compiledCode) {
      compiledCode =
        (await this.compileTypescriptCode(functionString)) ?? undefined
      if (compiledCode && model.id) {
        this.snippetRepository
          .update(model.id, { compiledCode })
          .catch((error) => {
            this.logger.error(
              `Backfill compiledCode failed for ${scope}: ${error.message}`,
            )
          })
      }
    }

    if (!compiledCode) {
      throw new InternalServerErrorException(
        'Compile serverless function code failed',
      )
    }

    const secretObj = model.secret
      ? qs.parse(
          EncryptUtil.decrypt(model.secret, `snippets.${model.id}.secret`),
        )
      : {}

    if (!isPlainObject(secretObj)) {
      throw new InternalServerErrorException(
        `secret parsing error, must be object, got ${typeof secretObj}`,
      )
    }

    const serializableReq = {
      query: context.req.query,
      headers: Object.fromEntries(
        Object.entries(context.req.headers || {}).filter(
          ([, v]) => typeof v !== 'function',
        ),
      ),
      // Preserve the sandbox's public string-valued wildcard contract.
      params: Object.fromEntries(
        Object.entries(context.req.params || {}).map(([key, value]) => [
          key === 'path' ? '*' : key,
          Array.isArray(value) ? value.join('/') : value,
        ]),
      ),
      method: context.req.method,
      url: context.req.url,
      ip: context.req.ip,
      body: context.req.body,
    }

    const sandboxContext = {
      req: serializableReq,
      res: {},
      hasAdminAccess: context.hasAdminAccess,
      isAuthenticated: context.hasAdminAccess,
      secret: secretObj as Record<string, unknown>,
      model: {
        id: model.id ?? '',
        name: modelName,
        reference: modelReference,
      },
    }

    const result = await this.sandboxService.execute(
      compiledCode,
      sandboxContext,
      {
        timeout: 30000,
        namespace: scope,
      },
    )

    this.saveInvocationLog(model, context, result).catch((error) => {
      this.logger.error(`Save invocation log failed: ${error.message}`)
    })

    if (!result.success) {
      this.logger.error(
        `Serverless function error [${scope}]: ${result.error?.message}`,
        result.error?.stack,
      )
      throw createAppException(AppErrorCode.SERVERLESS_ERROR, {
        message: result.error?.message || 'Unknown error, please check log',
      })
    }

    return result.data
  }

  async compileTypescriptCode(
    code: string,
  ): Promise<string | null | undefined> {
    const [{ transformAsync }, options] = await Promise.all([
      import('@babel/core'),
      getCompileTypeScriptBabelOptions(),
    ])
    const res = await transformAsync(code, options)
    if (!res) {
      throw new InternalServerErrorException('convert code error')
    }

    return res.code
  }

  private async saveInvocationLog(
    model: SnippetRow,
    context: ScopeContext,
    result: SandboxResult,
  ) {
    const { reference, name } = splitSnippetPath(model.path)
    await this.logRepository.record({
      functionId: model.id || null,
      reference,
      name,
      method: context.req.method,
      ip: context.req.ip,
      status: result.success ? 'success' : 'error',
      executionTime: result.executionTime,
      logs: result.logs || [],
      error: result.error,
    })
  }

  async getInvocationLogs(
    functionId: string,
    options: { page: number; size: number; status?: 'success' | 'error' },
  ) {
    const { page, size, status } = options
    const result = await this.logRepository.list({
      page,
      size,
      functionId,
      status,
    } as Parameters<ServerlessLogRepository['list']>[0])
    const totalPage = result.pagination.totalPage
    return {
      data: result.data.map(({ logs: _logs, ...row }) => row),
      pagination: {
        total: result.pagination.total,
        size,
        currentPage: page,
        totalPage,
        hasNextPage: result.pagination.hasNextPage,
        hasPrevPage: result.pagination.hasPrevPage,
      },
    }
  }

  async getInvocationLogDetail(id: string) {
    return this.logRepository.findLogById(id)
  }

  async isValidServerlessFunction(raw: string) {
    try {
      const [{ parseAsync }, { isFunction }, options] = await Promise.all([
        import('@babel/core'),
        import('@babel/types'),
        getCompileTypeScriptBabelOptions(),
      ])
      const ast = (await parseAsync(raw, options)) as t.File

      const { body } = ast.program as t.Program

      const hasEntryFunction = body.some(
        (node: t.Declaration) =>
          (node.type == 'ExportDefaultDeclaration' &&
            isHandlerFunction(node.declaration, isFunction)) ||
          isHandlerFunction(node, isFunction),
      )

      return hasEntryFunction
    } catch (error) {
      if (isDev) {
        console.error(error.message)
      }
      return error.message?.split('\n').at(0)
    }
  }

  private async pourBuiltInFunctions() {
    const combinedPaths: string[] = []
    const pathCodeMap = new Map<string, BuiltInFunctionObject>()
    for (const s of builtInSnippets) {
      const combined = joinSnippetPath(s.reference || 'built-in', s.path)
      combinedPaths.push(combined)
      pathCodeMap.set(combined, s)
    }

    const result =
      await this.snippetRepository.findFunctionsByPaths(combinedPaths)

    const migrationTasks: Promise<any>[] = []
    for (const doc of result) {
      const expected = pathCodeMap.get(doc.path)
      pathCodeMap.delete(doc.path)
      if (!expected) continue

      const patch: Record<string, unknown> = {}
      if (!doc.builtIn) patch.builtIn = true
      if (doc.raw !== expected.code) {
        patch.raw = expected.code
        patch.compiledCode = null
      }
      if (Object.keys(patch).length > 0) {
        migrationTasks.push(this.snippetRepository.update(doc.id, patch))
        if (patch.raw) {
          this.logger.log(`refresh built-in function: ${expected.name}`)
        }
      }
    }
    await Promise.all(migrationTasks)

    for (const [combinedPath, { code, method, name }] of pathCodeMap) {
      this.logger.log(`pour built-in function: ${name}`)
      const compiledCode = await this.compileTypescriptCode(code)
      await this.snippetRepository.create({
        type: SnippetType.Function,
        path: combinedPath,
        raw: code,
        compiledCode: compiledCode ?? null,
        method: method || 'get',
        enable: true,
        private: false,
        builtIn: true,
      })
    }
  }

  async isBuiltInFunction(id: string) {
    const document = await this.snippetRepository.findById(id)
    if (!document) return false
    const isBuiltin = document.type == SnippetType.Function && document.builtIn
    if (!isBuiltin) return false
    const { reference, name } = splitSnippetPath(document.path)
    return {
      name,
      reference: reference || 'built-in',
    }
  }

  async resetBuiltInFunction(model: { name: string; reference: string }) {
    const { name, reference } = model
    const builtInSnippet = builtInSnippets.find(
      (s) => s.path === name && s.reference === reference,
    )
    if (!builtInSnippet) {
      throw new InternalServerErrorException('built-in function not found')
    }

    const compiledCode = await this.compileTypescriptCode(builtInSnippet.code)
    await this.snippetRepository.updateByPath(
      joinSnippetPath(reference, name),
      {
        raw: builtInSnippet.code,
        compiledCode: compiledCode ?? null,
      },
    )
  }
}

function isHandlerFunction(
  node:
    | t.Declaration
    | t.FunctionDeclaration
    | t.ClassDeclaration
    | t.TSDeclareFunction
    | t.Expression,
  isFunction: typeof t.isFunction,
): boolean {
  // @ts-expect-error
  return isFunction(node) && node?.id?.name === 'handler'
}
