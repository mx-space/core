import type Mail from 'nodemailer/lib/mailer'

const CLOUDFLARE_API_BASE = 'https://api.cloudflare.com/client/v4'
const REQUEST_TIMEOUT_MS = 15_000

type Address = { address: string; name?: string }

export type CloudflareSendPayload = {
  from: Address
  to: string[]
  cc?: string[]
  bcc?: string[]
  reply_to?: string
  subject: string
  html?: string
  text?: string
  headers?: Record<string, string>
}

export type CloudflareSendResult = {
  message_id: string
  delivered: string[]
  permanent_bounces: string[]
  queued: string[]
  suppressed_recipients: string[]
}

type CloudflareApiResponse = {
  success: boolean
  errors?: Array<{ code: number; message: string }>
  result: CloudflareSendResult | null
}

export type CloudflareMailClientOptions = {
  accountId: string
  apiToken: string
  fetch?: typeof fetch
  logger?: { warn: (message: string) => void }
}

const NAMED_ADDRESS_RE = /^\s*(?:"([^"]*)"|([^<]*?))\s*<([^>]+)>\s*$/

const parseAddress = (input: string): Address | undefined => {
  const match = NAMED_ADDRESS_RE.exec(input)
  if (!match) {
    const address = input.trim()
    return address ? { address } : undefined
  }
  const name = (match[1] ?? match[2] ?? '').trim()
  const address = match[3].trim()
  if (!address) return undefined
  return name ? { address, name } : { address }
}

const collectAddresses = (input: unknown): Address[] => {
  if (!input) return []
  if (typeof input === 'string') {
    const parsed = parseAddress(input)
    return parsed ? [parsed] : []
  }
  if (Array.isArray(input)) return input.flatMap(collectAddresses)
  if (typeof input === 'object') {
    const { address, name } = input as { address?: string; name?: string }
    if (!address) return []
    return name ? [{ address, name }] : [{ address }]
  }
  return []
}

const toAddressList = (input: unknown) => {
  const list = collectAddresses(input).map((item) => item.address)
  return list.length > 0 ? list : undefined
}

const toContent = (input: unknown): string | undefined => {
  if (typeof input === 'string') return input || undefined
  if (Buffer.isBuffer(input)) return input.toString() || undefined
  return undefined
}

const toHeaders = (input: Mail.Options['headers']) => {
  if (!input || Array.isArray(input)) return undefined
  const entries = Object.entries(input).filter(
    (entry): entry is [string, string] => typeof entry[1] === 'string',
  )
  return entries.length > 0 ? Object.fromEntries(entries) : undefined
}

export const toCloudflareSendPayload = (
  options: Mail.Options,
): CloudflareSendPayload => {
  const from = collectAddresses(options.from)[0]
  if (!from) throw new Error('Cloudflare Email Sending: missing sender')
  const to = toAddressList(options.to)
  if (!to) throw new Error('Cloudflare Email Sending: missing recipient')
  const html = toContent(options.html)
  const text = toContent(options.text)
  if (!html && !text) throw new Error('Cloudflare Email Sending: empty body')

  const payload: CloudflareSendPayload = {
    from,
    to,
    subject: String(options.subject ?? ''),
  }
  const cc = toAddressList(options.cc)
  const bcc = toAddressList(options.bcc)
  const replyTo = collectAddresses(options.replyTo)[0]?.address
  const headers = toHeaders(options.headers)
  if (cc) payload.cc = cc
  if (bcc) payload.bcc = bcc
  if (replyTo) payload.reply_to = replyTo
  if (html) payload.html = html
  if (text) payload.text = text
  if (headers) payload.headers = headers
  return payload
}

const readBody = async (response: Response) => {
  const raw = await response.text()
  try {
    return JSON.parse(raw) as CloudflareApiResponse
  } catch {
    return undefined
  }
}

export const createCloudflareMailClient = ({
  accountId,
  apiToken,
  fetch: fetchImpl = fetch,
  logger,
}: CloudflareMailClientOptions) => {
  const endpoint = `${CLOUDFLARE_API_BASE}/accounts/${encodeURIComponent(accountId)}/email/sending/send`

  return {
    async sendMail(options: Mail.Options): Promise<CloudflareSendResult> {
      const response = await fetchImpl(endpoint, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${apiToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(toCloudflareSendPayload(options)),
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      })
      const body = await readBody(response)

      if (!response.ok || !body?.success || !body.result) {
        const detail =
          body?.errors?.map((e) => `${e.code} ${e.message}`).join('; ') ||
          response.statusText ||
          'unknown error'
        throw new Error(
          `Cloudflare Email Sending failed (${response.status}): ${detail}`,
        )
      }

      const { permanent_bounces = [], suppressed_recipients = [] } = body.result
      if (permanent_bounces.length > 0 || suppressed_recipients.length > 0) {
        logger?.warn(
          `Cloudflare Email Sending dropped recipients; bounced: [${permanent_bounces.join(', ')}], suppressed: [${suppressed_recipients.join(', ')}]`,
        )
      }
      return body.result
    },
  }
}
