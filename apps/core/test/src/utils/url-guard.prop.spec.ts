import fc from 'fast-check'
import { describe, expect, it, vi } from 'vitest'

vi.mock('~/global/env.global', async (importOriginal) => {
  const actual = await importOriginal<typeof import('~/global/env.global')>()
  return { ...actual, isDev: false }
})

const { isPrivateIp, parseAndValidateUrl, UnsafeUrlError } =
  await import('~/utils/url-guard')

const arbPrivateIpv4 = fc.oneof(
  fc
    .tuple(
      fc.integer({ min: 0, max: 255 }),
      fc.integer({ min: 0, max: 255 }),
      fc.integer({ min: 0, max: 255 }),
    )
    .map(([b, c, d]) => `10.${b}.${c}.${d}`),
  fc
    .tuple(
      fc.integer({ min: 0, max: 255 }),
      fc.integer({ min: 0, max: 255 }),
      fc.integer({ min: 0, max: 255 }),
    )
    .map(([b, c, d]) => `127.${b}.${c}.${d}`),
  fc
    .tuple(fc.integer({ min: 0, max: 255 }), fc.integer({ min: 0, max: 255 }))
    .map(([c, d]) => `169.254.${c}.${d}`),
  fc
    .tuple(
      fc.integer({ min: 16, max: 31 }),
      fc.integer({ min: 0, max: 255 }),
      fc.integer({ min: 0, max: 255 }),
    )
    .map(([b, c, d]) => `172.${b}.${c}.${d}`),
  fc
    .tuple(fc.integer({ min: 0, max: 255 }), fc.integer({ min: 0, max: 255 }))
    .map(([c, d]) => `192.168.${c}.${d}`),
  fc
    .tuple(
      fc.integer({ min: 64, max: 127 }),
      fc.integer({ min: 0, max: 255 }),
      fc.integer({ min: 0, max: 255 }),
    )
    .map(([b, c, d]) => `100.${b}.${c}.${d}`),
  fc
    .tuple(
      fc.integer({ min: 18, max: 19 }),
      fc.integer({ min: 0, max: 255 }),
      fc.integer({ min: 0, max: 255 }),
    )
    .map(([b, c, d]) => `198.${b}.${c}.${d}`),
  fc
    .tuple(
      fc.integer({ min: 224, max: 255 }),
      fc.integer({ min: 0, max: 255 }),
      fc.integer({ min: 0, max: 255 }),
      fc.integer({ min: 0, max: 255 }),
    )
    .map(([a, b, c, d]) => `${a}.${b}.${c}.${d}`),
)

describe('url-guard SSRF property invariants', () => {
  it('blocks every private IPv4 address directly and in IPv6-mapped/compatible encodings', () => {
    fc.assert(
      fc.property(arbPrivateIpv4, (ip) => {
        expect(isPrivateIp(ip, 4)).toBe(true)
        expect(isPrivateIp(`::ffff:${ip}`, 6)).toBe(true)
        expect(isPrivateIp(`::${ip}`, 6)).toBe(true)
        expect(() => parseAndValidateUrl(`http://${ip}/`)).toThrow(
          UnsafeUrlError,
        )
        expect(() => parseAndValidateUrl(`http://[::ffff:${ip}]/`)).toThrow(
          UnsafeUrlError,
        )
      }),
      { numRuns: 300 },
    )
  })

  it('blocks localhost and internal suffixes regardless of case or trailing DNS root dots', () => {
    const arbBlockedHost = fc.oneof(
      fc.constantFrom(
        'localhost',
        'localhost.localdomain',
        'broadcasthost',
        'ip6-localhost',
        'ip6-loopback',
      ),
      fc
        .tuple(
          fc.stringMatching(/^[a-z0-9]{1,12}$/),
          fc.constantFrom('.localhost', '.local', '.internal'),
        )
        .map(([label, suffix]) => `${label}${suffix}`),
    )

    fc.assert(
      fc.property(
        arbBlockedHost,
        fc.constantFrom('', '.', '..'),
        fc.boolean(),
        (host, dots, upper) => {
          const candidate = (upper ? host.toUpperCase() : host) + dots
          expect(() => parseAndValidateUrl(`http://${candidate}/`)).toThrow(
            UnsafeUrlError,
          )
        },
      ),
      { numRuns: 200 },
    )
  })

  it('rejects every non-http(s) protocol scheme', () => {
    fc.assert(
      fc.property(
        fc.constantFrom('file:', 'ftp:', 'gopher:', 'javascript:', 'data:'),
        fc.stringMatching(/^[a-z0-9/._-]{1,20}$/),
        (proto, rest) => {
          expect(() => parseAndValidateUrl(`${proto}//${rest}`)).toThrow(
            UnsafeUrlError,
          )
        },
      ),
      { numRuns: 100 },
    )
  })
})
