import cluster from 'node:cluster'
import { flushCompileCache } from 'node:module'
import { performance } from 'node:perf_hooks'

import { Logger } from '@innei/pretty-logger-nestjs'
import type { LoggerService } from '@nestjs/common'
import { NestFactory } from '@nestjs/core'
import type { NestNodeApplication } from '@nestjs/platform-node'
import pc from 'picocolors'
import wcmatch from 'wildcard-match'

import { CROSS_DOMAIN, DEBUG_MODE, PORT, TELEMETRY } from './app.config'
import { AppModule } from './app.module'
import { createHttpAdapter } from './common/adapters/node.adapter'
import { LoggingInterceptor } from './common/interceptors/logging.interceptor'
import { requestCaseNormalizationPipeInstance } from './common/pipes/case-normalization.pipe'
import { standardSchemaValidationPipeInstance } from './common/zod'
import { runAppMigrations } from './database/app-migrations/run-app-migrations'
import { logger } from './global/consola.global'
import { isDev, isMainProcess, isTest } from './global/env.global'
import { createWsAdapter } from './processors/gateway/ws/ws-adapter.factory'
import { checkInit } from './utils/check-init.util'
import { allowAllCors } from './utils/cors.util'
import {
  sendTelemetry,
  startHeartbeat,
  stopHeartbeat,
} from './utils/telemetry.util'

const Origin: false | string[] = Array.isArray(CROSS_DOMAIN.allowedOrigins)
  ? [...CROSS_DOMAIN.allowedOrigins]
  : false

const BOOT_NOISY_CONTEXTS = new Set([
  'InstanceLoader',
  'RoutesResolver',
  'RouterExplorer',
  'WebSocketsController',
])

// Production bundles mangle NestJS internal class names (e.g. RouterExplorer -> `e`),
// so match NestJS's verbose bootstrap messages as well while bootLogger is active.
const BOOT_NOISY_MESSAGE_RE =
  /^(?:Mapped \{.+?\} route|\S+ dependencies initialized|\S+ \{.*?\}:|\S+ subscribed to the ".+?" message)$/

function createBootLogger(delegate: LoggerService): LoggerService {
  if (process.env.MX_VERBOSE_BOOT === '1') {
    return delegate
  }
  return {
    log(message: unknown, ...optionalParams: unknown[]) {
      const context = optionalParams.at(-1)
      if (typeof context === 'string' && BOOT_NOISY_CONTEXTS.has(context)) {
        return
      }
      if (typeof message === 'string' && BOOT_NOISY_MESSAGE_RE.test(message)) {
        return
      }
      delegate.log(message, ...optionalParams)
    },
    error(message: unknown, ...optionalParams: unknown[]) {
      delegate.error(message, ...optionalParams)
    },
    warn(message: unknown, ...optionalParams: unknown[]) {
      delegate.warn(message, ...optionalParams)
    },
    debug: delegate.debug?.bind(delegate),
    verbose: delegate.verbose?.bind(delegate),
    fatal: delegate.fatal?.bind(delegate),
  }
}

export async function bootstrap() {
  const startedAt = performance.now()
  const isInit = await checkInit()
  const checkedAt = performance.now()

  const bootLogger = createBootLogger(new Logger())
  const app = await NestFactory.create<NestNodeApplication>(
    AppModule.register(isInit),
    createHttpAdapter(),
    { logger: bootLogger },
  )
  const createdAt = performance.now()

  // If Origin is not an array, allow all cross-origin requests

  const originMatchers = Origin
    ? Origin.map((host) => wcmatch(host))
    : undefined

  app.enableCors(
    isDev
      ? allowAllCors
      : originMatchers
        ? {
            origin: (origin, callback) => {
              let currentHost: string
              try {
                currentHost = new URL(origin || '').host
              } catch {
                currentHost = origin || ''
              }
              const allow = originMatchers.some((match) => match(currentHost))

              if (allow) {
                callback(null, origin || '')
              } else {
                callback(null, false)
              }
            },
            credentials: true,
            preflightContinue: false,
            optionsSuccessStatus: 204,
            methods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'OPTIONS'],
          }
        : allowAllCors,
  )

  if (isDev || DEBUG_MODE.logging) {
    app.useGlobalInterceptors(new LoggingInterceptor())
  }

  app.useGlobalPipes(
    requestCaseNormalizationPipeInstance,
    standardSchemaValidationPipeInstance,
  )
  app.useWebSocketAdapter(createWsAdapter(app))

  // Dev runs app-data migrations inline; prod boots them via the standalone
  // `app-migrate.ts` CLI invoked by docker `mx-migrate`. Both paths share the
  // same `AppMigrationsService` and respect the advisory lock + ledger, so
  // multiple cluster workers / replicas hitting this concurrently is safe.
  if (isDev && !isTest && process.env.MX_SKIP_DEV_MIGRATIONS !== '1') {
    await runAppMigrations(app)
  }
  const migratedAt = performance.now()
  await app.init()
  // Restore the full custom Logger once bootstrap route/module mapping finishes.
  app.useLogger(app.get(Logger))
  const initializedAt = performance.now()

  await app.listen(+PORT, '0.0.0.0', async () => {
    logger.info(
      `Startup phases: database=${Math.round(checkedAt - startedAt)}ms ` +
        `container=${Math.round(createdAt - checkedAt)}ms ` +
        `setup/migrations=${Math.round(migratedAt - createdAt)}ms ` +
        `app.init=${Math.round(initializedAt - migratedAt)}ms ` +
        `listen=${Math.round(performance.now() - initializedAt)}ms`,
    )
    logger.info('ENV:', process.env.NODE_ENV)
    const url = await app.getUrl()
    const pid = process.pid
    const env = cluster.isPrimary
    const prefix = env ? 'P' : 'W'
    if (!isMainProcess) {
      return
    }

    logger.success(`[${prefix + pid}] Server listen on: ${url}`)
    logger.success(
      `[${prefix + pid}] Admin Local Dashboard: ${url}/proxy/qaqdmin`,
    )
    logger.info(
      `[${prefix + pid}] If you want to debug local dev dashboard on production environment with https domain, you can go to: https://<your-prod-domain>/proxy/qaqdmin/dev-proxy`,
    )
    logger.info(
      `[${prefix + pid}] If you want to debug local dev dashboard on dev environment with same site domain, you can go to: http://localhost:2333/proxy/qaqdmin/dev-proxy`,
    )
    logger.info(`Server is up. ${pc.yellow(`+${performance.now() | 0}ms`)}`)
    // Persist V8 bytecode cache immediately so subsequent boots benefit even if
    // the process is later terminated with SIGKILL.
    try {
      flushCompileCache()
    } catch {
      // Ignore if compile cache is unavailable.
    }

    if (TELEMETRY.enable) {
      logger.info(
        '[Telemetry] Anonymous telemetry is enabled. To disable, use --disable_telemetry or set MX_DISABLE_TELEMETRY=true',
      )
      sendTelemetry('startup')
      startHeartbeat()
    } else {
      logger.info('[Telemetry] Telemetry is disabled.')
    }

    // process.once: second Ctrl+C falls through to Node default for force-kill.
    const shutdown = async (signal: NodeJS.Signals) => {
      logger.info(`Received ${signal}, shutting down...`)
      if (TELEMETRY.enable) stopHeartbeat()
      try {
        await app.close()
      } catch (e) {
        logger.error('Error during shutdown:', e)
      }
      process.exit(0)
    }
    process.once('SIGINT', shutdown)
    process.once('SIGTERM', shutdown)
  })
}
