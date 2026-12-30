import { fileURLToPath } from 'node:url';
import { createVitestConfig, nuxtTestProject, testSetup } from '@magicians/config/vitest';

export default createVitestConfig({
  test: {
    projects: [
      {
        extends: true,
        test: {
          name: 'server',
          include: ['server/**/*.test.ts'],
          environment: 'node',
        },
      },
      await nuxtTestProject({
        test: {
          name: 'nuxt',
          include: ['app/**/*.test.ts'],
          setupFiles: testSetup,
          environment: 'nuxt',
          environmentOptions: {
            nuxt: { rootDir: fileURLToPath(new URL('./.playground', import.meta.url)) },
          },
        },
      }),
    ],
    coverage: {
      include: ['app/**/*.{ts,vue}', 'server/**/*.ts', 'shared/**/*.ts', 'testing/**/*.ts'],
      // Nitro glue: each route reads the site the config names and hands it to the tested helpers.
      exclude: ['**/*.test.ts', 'server/{api,routes}/**'],
    },
  },
});
