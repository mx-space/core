import { createPgTestDatabase } from 'test/helper/pg-verify-url'

import { AppMigrationsService } from '~/database/app-migrations/app-migrations.service'
import { loadCurrentConfig } from '~/modules/configs/configs.current'
import { EncryptUtil } from '~/utils/encrypt.util'

it('drops the retired third-party turnstile keys and keeps sibling integrations', async () => {
  const context = await createPgTestDatabase('mx_retire_turnstile', {
    configCurrent: false,
  })
  try {
    await context.pool.query(
      "INSERT INTO options (id,name,value) VALUES ('100','thirdPartyServiceIntegration',$1)",
      [
        {
          tmdb: {
            enabled: true,
            apiKey: EncryptUtil.encrypt(
              'existing-tmdb-private',
              'thirdPartyServiceIntegration.tmdb.apiKey',
            ),
          },
          turnstile: {
            siteKey: 'old-site',
            secretKey: EncryptUtil.encrypt(
              'old-secret',
              'thirdPartyServiceIntegration.turnstile.secretKey',
            ),
          },
        },
      ],
    )

    await new AppMigrationsService(context.db, context.pool).run()

    const value = (
      await context.pool.query(
        "SELECT value FROM options WHERE name='thirdPartyServiceIntegration'",
      )
    ).rows[0].value
    expect(value).not.toHaveProperty('turnstile')
    expect(
      EncryptUtil.decrypt(
        value.tmdb.apiKey,
        'thirdPartyServiceIntegration.tmdb.apiKey',
      ),
    ).toBe('existing-tmdb-private')
  } finally {
    await context.close()
  }
}, 60_000)

it('ignores retired turnstile keys an older release wrote back after the migration', () => {
  const config = loadCurrentConfig({
    thirdPartyServiceIntegration: {
      tmdb: { enabled: true, apiKey: 'kept' },
      turnstile: { siteKey: 'old', secretKey: 'old' },
    },
  })

  expect(config.thirdPartyServiceIntegration).not.toHaveProperty('turnstile')
  expect(config.thirdPartyServiceIntegration.tmdb).toMatchObject({
    enabled: true,
    apiKey: 'kept',
  })
})

it('still refuses other undeclared configuration fields', () => {
  expect(() =>
    loadCurrentConfig({ thirdPartyServiceIntegration: { unknownThing: {} } }),
  ).toThrow(/migration is required/)
})
