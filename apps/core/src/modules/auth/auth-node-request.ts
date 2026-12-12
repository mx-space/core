import { IncomingMessage } from 'node:http'

import { getIp } from '~/utils/ip.util'

export const AUTH_CLIENT_IP_HEADER = 'x-mx-client-ip'

/** Reconstruct the Node request handed to Better Auth after middleware mounting. */
export function createAuthNodeRequest(
  request: IncomingMessage & { originalUrl?: string },
  secure: boolean,
) {
  const headers = { ...request.headers }
  delete headers[AUTH_CLIENT_IP_HEADER]
  const clientIp = getIp(request)
  if (clientIp) headers[AUTH_CLIENT_IP_HEADER] = clientIp

  return Object.assign(new IncomingMessage(request.socket), request, {
    url: request.originalUrl ?? request.url,
    // url is now absolute within the application, not relative to the mount.
    // better-call otherwise joins baseUrl and url, losing OAuth query values.
    baseUrl: '',
    headers,
    socket: Object.assign(request.socket, { encrypted: secure }),
  })
}
