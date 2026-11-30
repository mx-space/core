import type { NestNodeApplication } from '@nestjs/platform-node'

export const allowAllCors: Parameters<NestNodeApplication['enableCors']>[0] = {
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'OPTIONS'],
  origin: (origin, callback) => callback(null, origin || false),
}
