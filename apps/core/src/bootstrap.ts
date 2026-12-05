import cluster from 'node:cluster'
import { performance } from 'node:perf_hooks'

import { Logger } from '@innei/pretty-logger-nestjs'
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

export async function bootstrap() {
  const startedAt = performance.now()
  const isInit = await checkInit()
  const checkedAt = performance.now()

  const app = await NestFactory.create<NestNodeApplication>(
    AppModule.register(isInit),
    createHttpAdapter(),
  )
  const createdAt = performance.now()

  // Replace NestJS built-in logger with our custom Logger
  app.useLogger(app.get(Logger))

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
  if (isDev && !isTest) {
    await runAppMigrations(app)
  }
  const migratedAt = performance.now()
  await app.init()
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
