import { createReadStream, existsSync, statSync } from 'node:fs'
import fs from 'node:fs/promises'
import path, { extname, join } from 'node:path'

import { Controller, Get, Query, Req, Res } from '@nestjs/common'
import { SkipThrottle } from '@nestjs/throttler'
import ejs from 'ejs'
import type { NodeResponse, NodeRequest } from '@nestjs/platform-node'
import { lookup } from 'mime-types'

import { HTTPDecorators } from '~/common/decorators/http.decorator'
import { resolveAdminAssetRoot } from '~/constants/path.constant'
import { isDev } from '~/global/env.global'
import { AssetService } from '~/processors/helper/helper.asset.service'

import { AdminDownloadManager } from './admin-download.manager'
import { PageProxyService } from './pageproxy.service'

@Controller('/')
@SkipThrottle()
@HTTPDecorators.SkipLogging
export class PageProxyController {
  constructor(
    private readonly service: PageProxyService,
    private readonly assetService: AssetService,
    private readonly downloadManager: AdminDownloadManager,
  ) {}

  @Get('/proxy/qaqdmin')
  @HTTPDecorators.RawResponse
  async getLocalBundledAdmin(@Query() query: any, @Res() reply: NodeResponse) {
    if ((await this.service.checkCanAccessAdminProxy()) === false) {
      return reply.type('application/json').status(403).send({
        message: 'admin proxy not enabled',
      })
    }

    if (query.log) {
      return this.sendResponse(reply, this.downloadManager.handleLogPolling())
    }

    const entryPath = path.join(
      resolveAdminAssetRoot('index.html'),
      'index.html',
    )
    if (!existsSync(entryPath)) {
      return this.sendResponse(
        reply,
        await this.downloadManager.handleDownloadStart(),
      )
    }

    try {
      const entry = await fs.readFile(entryPath, 'utf8')
      const injectEnv = await this.service.injectAdminEnv(entry, {
        ...(await this.service.getUrlFromConfig()),
        from: 'server',
      })

      return reply
        .type('text/html')
        .send(await this.service.rewriteAdminEntryAssetPath(injectEnv))
    } catch (error) {
      isDev && console.error(error)
      return reply.status(500).send({
        message: error.message,
      })
    }
  }

  @Get('/proxy/qaqdmin/dev-proxy')
  @HTTPDecorators.RawResponse
  async proxyLocalDev(@Res() reply: NodeResponse) {
    const template = (await this.assetService.getAsset(
      '/render/local-dev.ejs',
      { encoding: 'utf-8' },
    )) as string

    const urls = await this.service.getUrls()
    reply.type('text/html').send(
      ejs.render(template, {
        web_url: urls.webUrl,
        gateway_url: urls.wsUrl,
        base_api: urls.serverUrl,
      }),
    )
  }

  @Get('/proxy/*path')
  @HTTPDecorators.RawResponse
  async proxyAssetRoute(
    @Req() request: NodeRequest,
    @Res() reply: NodeResponse,
  ) {
    if ((await this.service.checkCanAccessAdminProxy()) === false) {
      return reply.type('application/json').status(403).send({
        message: 'admin proxy not enabled, proxy assets is forbidden',
      })
    }

    const url = request.url || '/'
    const relativePath = url.replace(/^\/proxy\//, '')
    const assetRoot = resolveAdminAssetRoot(relativePath)
    const assetPath = join(assetRoot, relativePath)
    const resolvedAsset = path.resolve(assetPath)
    if (
      !resolvedAsset.startsWith(path.resolve(assetRoot) + path.sep) &&
      resolvedAsset !== path.resolve(assetRoot)
    ) {
      return reply.status(403).send({ message: 'path traversal denied' })
    }

    if (!existsSync(assetPath)) {
      return reply.status(404).send()
    }

    if (!statSync(assetPath).isFile()) {
      return reply.type('application/json').status(400).send({
        message: "can't serve directory",
      })
    }

    try {
      const stream = createReadStream(assetPath)

      reply.set('cache-control', 'public, max-age=31536000')
      reply.set('expires', new Date(Date.now() + 31536000 * 1000).toUTCString())

      stream.on('error', (err) => {
        console.error('Stream error:', err)
        if (!reply.headersSent) {
          reply.status(500).send({ message: 'File read error' })
        }
      })

      const mimeType = lookup(extname(assetPath))
      if (mimeType) {
        reply.type(mimeType)
      }
      return reply.send(stream)
    } catch (error) {
      console.error('Asset serving error:', error)
      return reply.status(500).send({
        message: 'Failed to serve asset',
      })
    }
  }

  private sendResponse(
    reply: NodeResponse,
    response: { code: number; type?: string; body?: string },
  ) {
    const res = reply.status(response.code)
    if (response.type) {
      res.type(response.type)
    }
    return res.send(response.body)
  }
}
