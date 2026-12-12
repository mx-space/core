import type {
  DynamicModule,
  MiddlewareConsumer,
  NestModule,
  Type,
} from '@nestjs/common'
import { Module } from '@nestjs/common'
import { APP_FILTER, APP_GUARD, APP_INTERCEPTOR } from '@nestjs/core'

import { AppController } from './app.controller'
import { AppExceptionFilter } from './common/filters/app-exception.filter'
import { DemoGuard } from './common/guards/demo.guard'
import { RolesGuard } from './common/guards/roles.guard'
import { SpiderGuard } from './common/guards/spider.guard'
import { ExtendThrottlerGuard } from './common/guards/throttler.guard'
import { AnalyzeInterceptor } from './common/interceptors/analyze.interceptor'
import { HttpCacheInterceptor } from './common/interceptors/cache.interceptor'
import { DbQueryInterceptor } from './common/interceptors/db-query.interceptor'
import { IdempotenceInterceptor } from './common/interceptors/idempotence.interceptor'
import { ResponseInterceptor } from './common/interceptors/response.interceptor'
import { RequestContextMiddleware } from './common/middlewares/request-context.middleware'
import { AckModule } from './modules/ack/ack.module'
import { ActivityModule } from './modules/activity/activity.module'
import { AggregateModule } from './modules/aggregate/aggregate.module'
import { AiModule } from './modules/ai/ai.module'
import { AnalyzeModule } from './modules/analyze/analyze.module'
import { ArticleBodyModule } from './modules/article-body/article-body.module'
import { AuthModule } from './modules/auth/auth.module'
import { ReviewDemoModule } from './modules/auth/review-demo.module'
import { BackupModule } from './modules/backup/backup.module'
import { CategoryModule } from './modules/category/category.module'
import { CommentModule } from './modules/comment/comment.module'
import { CompanionModule } from './modules/companion/companion.module'
import { ConfigsModule } from './modules/configs/configs.module'
import { ContentMigrationModule } from './modules/content-migration/content-migration.module'
import { ContentUsageModule } from './modules/content-usage/content-usage.module'
import { CronTaskModule } from './modules/cron-task/cron-task.module'
import { DebugModule } from './modules/debug/debug.module'
import { DependencyModule } from './modules/dependency/dependency.module'
import { DraftModule } from './modules/draft/draft.module'
import { EnrichmentModule } from './modules/enrichment/enrichment.module'
import { FeedModule } from './modules/feed/feed.module'
import { FileModule } from './modules/file/file.module'
import { HealthModule } from './modules/health/health.module'
import { HelperModule as BizHelperModule } from './modules/helper/helper.module'
import { InitModule } from './modules/init/init.module'
import { CaptchaModule } from './modules/captcha/captcha.module'
import { LinkModule } from './modules/link/link.module'
import { MarkdownModule } from './modules/markdown/markdown.module'
import { MembershipModule } from './modules/membership/membership.module'
import { MetaPresetModule } from './modules/meta-preset/meta-preset.module'
import { NoteModule } from './modules/note/note.module'
import { OptionModule } from './modules/option/option.module'
import { OwnerModule } from './modules/owner/owner.module'
import { PageModule } from './modules/page/page.module'
import { PageProxyModule } from './modules/pageproxy/pageproxy.module'
import { PollModule } from './modules/poll/poll.module'
import { PostModule } from './modules/post/post.module'
import { ProjectModule } from './modules/project/project.module'
import { PublishModule } from './modules/publish/publish.module'
import { PushModule } from './modules/push/push.module'
import { ReaderModule } from './modules/reader/reader.module'
import { RecentlyModule } from './modules/recently/recently.module'
import { RenderEjsModule } from './modules/render/render.module'
import { SayModule } from './modules/say/say.module'
import { SearchModule } from './modules/search/search.module'
import { ServerTimeModule } from './modules/server-time/server-time.module'
import { ServerlessModule } from './modules/serverless/serverless.module'
import { SitemapModule } from './modules/sitemap/sitemap.module'
import { SlugTrackerModule } from './modules/slug-tracker/slug-tracker.module'
import { SnippetModule } from './modules/snippet/snippet.module'
import { SubscribeModule } from './modules/subscribe/subscribe.module'
import { TaskModule } from './modules/task/task.module'
import { TopicModule } from './modules/topic/topic.module'
import { UpdateModule } from './modules/update/update.module'
import { WebhookModule } from './modules/webhook/webhook.module'
import { BrowserRunModule } from './processors/browser-run/browser-run.module'
import { DatabaseModule } from './processors/database/database.module'
import { GatewayModule } from './processors/gateway/gateway.module'
import { HelperModule } from './processors/helper/helper.module'
import { PrettyLoggerModule } from './processors/logger/pretty-logger.module'
import { RedisModule } from './processors/redis/redis.module'
import { TaskQueueModule } from './processors/task-queue/task-queue.module'
import { SampleResponseInterceptor } from './shared/sample/sample-response.interceptor'

@Module({
  imports: [
    PrettyLoggerModule,
    DatabaseModule,
    RedisModule,
    TaskQueueModule,

    // biz module
    AiModule,
    AckModule,
    ActivityModule,
    AggregateModule,
    ArticleBodyModule,
    AnalyzeModule,
    EnrichmentModule,
    AuthModule.forRoot(),
    ReviewDemoModule,
    BackupModule,
    BizHelperModule,
    CategoryModule,
    CommentModule,
    CompanionModule,
    ConfigsModule,
    ContentMigrationModule,
    ContentUsageModule,
    CronTaskModule,

    DependencyModule,
    DraftModule,
    FeedModule,
    FileModule,
    HealthModule,
    CaptchaModule,
    LinkModule,
    MarkdownModule,
    MembershipModule,
    MetaPresetModule,
    NoteModule,
    OptionModule,
    PageModule,
    PollModule,
    PostModule,
    PublishModule,
    ProjectModule,
    PushModule,
    RecentlyModule,
    ReaderModule,
    SayModule,
    SearchModule,
    ServerlessModule,
    ServerTimeModule,
    SitemapModule,
    SlugTrackerModule,
    SnippetModule,
    SubscribeModule,
    TaskModule,
    TopicModule,
    UpdateModule,
    OwnerModule,
    WebhookModule,

    PageProxyModule,
    RenderEjsModule,
    // end biz

    BrowserRunModule,
    GatewayModule,
    HelperModule,

    isDev && DebugModule,
  ].filter(Boolean) as Type<NestModule>[],
  controllers: [AppController],
  providers: [
    {
      provide: APP_INTERCEPTOR,
      useClass: DbQueryInterceptor,
    },
    {
      provide: APP_INTERCEPTOR,
      useClass: AnalyzeInterceptor,
    },

    {
      provide: APP_INTERCEPTOR,
      useClass: HttpCacheInterceptor,
    },

    {
      provide: APP_INTERCEPTOR,
      useClass: ResponseInterceptor,
    },

    {
      provide: APP_INTERCEPTOR,
      useClass: SampleResponseInterceptor,
    },

    {
      provide: APP_INTERCEPTOR,
      useClass: IdempotenceInterceptor,
    },

    {
      provide: APP_FILTER,
      useClass: AppExceptionFilter,
    },
    {
      provide: APP_GUARD,
      useClass: SpiderGuard,
    },
    {
      provide: APP_GUARD,
      useClass: DemoGuard,
    },
    {
      provide: APP_GUARD,
      useClass: RolesGuard,
    },
    {
      provide: APP_GUARD,
      useClass: ExtendThrottlerGuard,
    },
  ],
})
export class AppModule implements NestModule {
  static register(isInit: boolean): DynamicModule {
    return {
      module: AppModule,
      imports: [!isInit && InitModule].filter(Boolean) as Type<NestModule>[],
    }
  }
  configure(consumer: MiddlewareConsumer) {
    consumer.apply(RequestContextMiddleware).forRoutes('*app')
  }
}
