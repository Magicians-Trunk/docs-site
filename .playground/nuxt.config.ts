import type { DocsConfig } from '../shared/docs.ts';

/** Test and build host for the layer. Dev-only modules live here, so the sites never inherit them. */
export default defineNuxtConfig({
  extends: ['..'],
  modules: ['@nuxt/test-utils/module'],
  // A site names its books here. The layer's tests serve theirs, so this host has none.
  runtimeConfig: { docs: { origin: 'https://docs.test', books: {} } satisfies DocsConfig },
  // With no books, the top of the site is no page, so the build prerenders only search's file.
  routeRules: { '/': { prerender: false } },
  typescript: {
    // The crawl the sites' tests run mounts the app, so it type-checks with the app.
    tsConfig: { include: ['../../testing/**/*'] },
    nodeTsConfig: {
      // The layer's own Vite+ and Vitest configs sit outside the playground, so Nuxt's node
      // project would skip them.
      include: ['../../vite.config.ts', '../../vitest.config.ts'],
    },
  },
});
