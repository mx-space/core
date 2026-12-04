import { Global, Module } from '@nestjs/common'

import { BrowserRunService } from './browser-run.service'

@Global()
@Module({
  providers: [BrowserRunService],
  exports: [BrowserRunService],
})
export class BrowserRunModule {}
