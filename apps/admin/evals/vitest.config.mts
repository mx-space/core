import { defineConfig, mergeConfig } from 'vitest/config'

import base from '../vite.config.mts'

export default defineConfig((env) =>
  mergeConfig(base(env), {
    test: {
      environment: 'node',
      include: ['evals/**/*.eval.ts'],
      testTimeout: 60 * 60 * 1000,
    },
  }),
)
