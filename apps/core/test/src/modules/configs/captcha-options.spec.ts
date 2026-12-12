import { generateFormDSL } from '~/modules/configs/configs.dsl.util'
import { generateDefaultConfig } from '~/modules/configs/configs.default'
import { CaptchaOptionsSchema } from '~/modules/configs/configs.schema'
import { isEncryptedPath } from '~/modules/configs/configs.secret-paths'

describe('captchaOptions', () => {
  test('ships disabled with every scene off', () => {
    expect(generateDefaultConfig().captchaOptions).toEqual({
      enable: false,
      provider: 'turnstile',
      siteKey: '',
      secretKey: '',
      scenes: { friendLink: false, guestComment: false },
    })
  })

  test('stores the secret key encrypted and the site key in plain text', () => {
    expect(isEncryptedPath('captchaOptions.secretKey')).toBe(true)
    expect(isEncryptedPath('captchaOptions.siteKey')).toBe(false)
  })

  test('rejects an unknown provider', () => {
    expect(
      CaptchaOptionsSchema.safeParse({ provider: 'recaptcha' }).success,
    ).toBe(false)
  })

  test('appears under the protection group in the settings form', () => {
    const group = generateFormDSL().groups.find((g) => g.key === 'protection')

    expect(group?.sections.map((s) => s.key)).toEqual(['captchaOptions'])
  })
})
