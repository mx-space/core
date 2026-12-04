import { generateFormDSL } from '~/modules/configs/configs.dsl.util'

describe('generateFormDSL', () => {
  test('excludes the seo.i18n field from the generated form schema', () => {
    const dsl = generateFormDSL()

    const siteGroup = dsl.groups.find((group) => group.key === 'site')
    const seoSection = siteGroup?.sections.find(
      (section) => section.key === 'seo',
    )

    expect(seoSection).toBeTruthy()
    expect(seoSection?.fields.some((field) => field.key === 'i18n')).toBe(false)
  })

  test('exposes provider-neutral membership credential fields', () => {
    const dsl = generateFormDSL()

    const membershipSection = dsl.groups
      .find((group) => group.key === 'membership')
      ?.sections.find((section) => section.key === 'membership')

    expect(
      membershipSection?.fields.map(({ key, title }) => ({ key, title })),
    ).toEqual(
      expect.arrayContaining([
        { key: 'apiKey', title: 'API key' },
        { key: 'webhookSigningKey', title: 'Webhook signing key' },
        { key: 'environment', title: 'Environment' },
      ]),
    )
  })

  test('renders mail fallback providers as an ordered multi-select', () => {
    const dsl = generateFormDSL()
    const mailSection = dsl.groups
      .flatMap((group) => group.sections)
      .find((section) => section.key === 'mailOptions')
    const fallback = mailSection?.fields.find(
      (field) => field.key === 'fallbackProviders',
    )

    expect(fallback?.ui.component).toBe('multi-select')
    expect(fallback?.ui.options?.map((option) => option.value)).toEqual([
      'smtp',
      'resend',
      'cloudflare',
    ])
  })

  test('keeps media features inside the unified AI section instead of exposing duplicate credential sections', () => {
    const dsl = generateFormDSL()
    const aiSections =
      dsl.groups.find((group) => group.key === 'ai')?.sections ?? []

    expect(aiSections.map((section) => section.key)).toEqual(['ai'])
    expect(
      aiSections[0]?.fields.some((field) => field.key === 'providers'),
    ).toBe(true)
  })
})
