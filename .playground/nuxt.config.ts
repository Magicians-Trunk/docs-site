import { defineNuxtConfig } from 'nuxt/config';
import { nuxt } from '@magicians/config/nuxt';
import { fileURLToPath } from 'node:url';
import type { DocsConfig } from '../shared/docs.ts';

/**
 * The one book of the host, of made-up pages, so its build renders pages and checks their links. They
 * show the layer's own version.
 */
const docs: DocsConfig = {
  origin: 'https://docs.test',
  books: {
    '': {
      root: fileURLToPath(new URL('./book', import.meta.url)),
      entries: ['README.md'],
      split: false,
      package: fileURLToPath(new URL('..', import.meta.url)),
    },
  },
};

/** Test and build host for the layer. Dev-only modules live here, so the sites never inherit them. */
export default defineNuxtConfig({
  ...nuxt,
  extends: ['..'],
  modules: ['@nuxt/test-utils/module'],
  // A first page of a site's own stays drawn while another tab shows, by this name.
  app: { keepalive: { include: 'FrontPage' } },
  runtimeConfig: { docs },
  typescript: {
    // The crawl the sites' tests run mounts the app, so it type-checks with the app.
    tsConfig: { include: ['../../testing/**/*'] },
    nodeTsConfig: {
      // The layer's own Vite+ and Vitest configs and its clone step sit outside the playground, so
      // Nuxt's node project would skip them.
      include: ['../../vite.config.ts', '../../vitest.config.ts', '../../clones/**/*'],
    },
  },
});
