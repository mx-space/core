import type { INestApplicationContext } from '@nestjs/common'
import { LazyModuleLoader } from '@nestjs/core'

export async function runAppMigrations(app: INestApplicationContext) {
  const [{ AppMigrationsModule }, { AppMigrationsService }] = await Promise.all(
    [import('./app-migrations.module'), import('./app-migrations.service')],
  )
  const migrations = await app
    .get(LazyModuleLoader)
    .load(() => AppMigrationsModule)
  await migrations.get(AppMigrationsService).run()
}
