import { lookup } from 'node:dns/promises'
import { isIP } from 'node:net'

import { isDev } from '~/global/env.global'

const BLOCKED_HOSTNAMES = new Set([
  'localhost',
  'localhost.localdomain',
  'broadcasthost',
  'ip6-localhost',
  'ip6-loopback',
])

const BLOCKED_HOSTNAME_SUFFIXES = ['.localhost', '.local', '.internal']

export class UnsafeUrlError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'UnsafeUrlError'
  }
}

export function parseAndValidateUrl(raw: string): URL {
  let url: URL
  try {
    url = new URL(raw)
  } catch {
    throw new UnsafeUrlError(`Invalid URL: ${raw}`)
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    throw new UnsafeUrlError(`Disallowed protocol: ${url.protocol}`)
  }
  const host = url.hostname.toLowerCase().replace(/\.+$/, '')
  if (!host) throw new UnsafeUrlError('Empty hostname')
  if (isDev) return url
  if (BLOCKED_HOSTNAMES.has(host)) {
    throw new UnsafeUrlError(`Blocked hostname: ${host}`)
  }
  if (BLOCKED_HOSTNAME_SUFFIXES.some((s) => host.endsWith(s))) {
    throw new UnsafeUrlError(`Blocked hostname suffix: ${host}`)
  }
  const stripped = stripIpv6Brackets(host)
  const ipKind = isIP(stripped)
  if (ipKind !== 0 && isPrivateIp(stripped, ipKind)) {
    throw new UnsafeUrlError(`Private IP literal: ${host}`)
  }
  return url
}

export async function assertHostnameSafe(hostname: string): Promise<void> {
  if (isDev) return
  if (isIP(stripIpv6Brackets(hostname)) !== 0) return
  let addrs: { address: string; family: number }[]
  try {
    addrs = await lookup(hostname, { all: true })
  } catch (error) {
    throw new UnsafeUrlError(
      `DNS lookup failed for ${hostname}: ${(error as Error).message}`,
    )
  }
  if (addrs.length === 0) {
    throw new UnsafeUrlError(`No DNS records for ${hostname}`)
  }
  for (const a of addrs) {
    if (isPrivateIp(a.address, a.family === 4 ? 4 : 6)) {
      throw new UnsafeUrlError(
        `Hostname ${hostname} resolves to private/internal IP ${a.address}`,
      )
    }
  }
}

export function stripIpv6Brackets(host: string): string {
  if (host.startsWith('[') && host.endsWith(']')) return host.slice(1, -1)
  return host
}

export function isPrivateIp(addr: string, family: number): boolean {
  if (family === 4) return isPrivateIpv4(addr)
  if (family === 6) return isPrivateIpv6(addr)
  return true
}

function isPrivateIpv4(addr: string): boolean {
  const parts = addr.split('.').map((p) => Number(p))
  if (
    parts.length !== 4 ||
    parts.some((p) => !Number.isInteger(p) || p < 0 || p > 255)
  ) {
    return true
  }
  const [a, b] = parts
  if (a === 0) return true
  if (a === 10) return true
  if (a === 127) return true
  if (a === 169 && b === 254) return true
  if (a === 172 && b >= 16 && b <= 31) return true
  if (a === 192 && b === 168) return true
  if (a === 192 && b === 0) return true
  if (a === 198 && (b === 18 || b === 19)) return true
  if (a === 100 && b >= 64 && b <= 127) return true
  if (a >= 224) return true
  return false
}

function isPrivateIpv6(addr: string): boolean {
  if (isIP(addr) !== 6 || addr.includes('%')) return true
  const normalized = new URL(`http://[${addr}]/`).hostname.slice(1, -1)
  const [left, right] = normalized.split('::')
  const head = left ? left.split(':') : []
  const tail = right ? right.split(':') : []
  const words =
    right === undefined
      ? head
      : [
          ...head,
          ...Array.from({ length: 8 - head.length - tail.length }, () => '0'),
          ...tail,
        ]
  const parts = words.map((word) => Number.parseInt(word, 16))
  if (
    parts.slice(0, 5).every((word) => word === 0) &&
    (parts[5] === 0 || parts[5] === 0xffff)
  ) {
    return isPrivateIpv4(
      `${parts[6] >> 8}.${parts[6] & 255}.${parts[7] >> 8}.${parts[7] & 255}`,
    )
  }
  // Only globally routable unicast; reject tunneling ranges as well.
  return (
    (parts[0] & 0xe000) !== 0x2000 ||
    parts[0] === 0x2002 ||
    (parts[0] === 0x2001 && parts[1] === 0)
  )
}
