import { resolve } from 'node:path'

import swc from 'unplugin-swc'
import tsconfigPath from 'vite-tsconfig-paths'
import { defineConfig } from 'vitest/config'

const sharedAiDependencies = [
  '@earendil-works/pi-agent-core',
  '@earendil-works/pi-ai',
  '@haklex/rich-headless',
  '@innei/message-engine',
  'lexical',
  'typebox',
  'zod',
]

export default defineConfig({
  root: './test',
  test: {
    include: ['**/*.spec.ts'],
    exclude: ['**/node_modules/**', '**/.git/**', '**/*.e2e-spec.ts', '**/*.e2e.spec.ts'],

    globals: true,
    setupFiles: [
      resolve(import.meta.dirname, './test/setup-global.ts'),
      resolve(import.meta.dirname, './test/setupFiles/unit-lifecycle.ts'),
    ],
    environment: 'node',
    hookTimeout: 30_000,
  },

  resolve: {
    dedupe: sharedAiDependencies,
    alias: {
      '~/app.config': resolve(import.meta.dirname, './src/app.config.test.ts'),
      '~/common/decorators/auth.decorator': resolve(
        import.meta.dirname,
        './test/mock/decorators/auth.decorator.ts',
      ),
    },
  },

  esbuild: false,

  define: {
    __DEV__: 'true',
    __TEST__: 'true',
  },

  plugins: [
    swc.vite(),

    tsconfigPath({
      projects: [
        resolve(import.meta.dirname, './test/tsconfig.json'),
        resolve(import.meta.dirname, './tsconfig.json'),
      ],
    }),
  ],
})
