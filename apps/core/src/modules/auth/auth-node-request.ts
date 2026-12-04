import { IncomingMessage } from 'node:http'

/** Reconstruct the Node request handed to Better Auth after middleware mounting. */
export function createAuthNodeRequest(
  request: IncomingMessage & { originalUrl?: string },
  secure: boolean,
) {
  return Object.assign(new IncomingMessage(request.socket), request, {
    url: request.originalUrl ?? request.url,
    // url is now absolute within the application, not relative to the mount.
    // better-call otherwise joins baseUrl and url, losing OAuth query values.
    baseUrl: '',
    socket: Object.assign(request.socket, { encrypted: secure }),
  })
}
