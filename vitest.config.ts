import { fileURLToPath } from 'node:url';
import { createVitestConfig, nuxtTestProject, testSetup } from '@magicians/config/vitest';

export default createVitestConfig({
  test: {
    projects: [
      {
        extends: true,
        test: {
          name: 'server',
          include: ['{clones,server}/**/*.test.ts'],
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
      include: [
        'app/**/*.{ts,vue}',
        'clones/**/*.ts',
        'server/**/*.ts',
        'shared/**/*.ts',
        'testing/**/*.ts',
      ],
      exclude: [
        '**/*.test.ts',
        // The command of the clone step, which runs git, vp and the network as it loads.
        'clones/main.ts',
        // Nitro glue: each route reads the site the config names and hands it to the tested helpers.
        'server/{api,routes}/**',
      ],
    },
  },
});
