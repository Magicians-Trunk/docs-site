import { existsSync, readdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { NitroHooks } from 'nitropack/types';
import { useNuxt } from 'nuxt/kit';
import type { Nuxt, NuxtHooks } from 'nuxt/schema';
import { noRootPageError, prerenderRoutes, servedAssets } from './server/utils/generate.ts';
import { readDocument } from './server/utils/read.ts';
import type { DocsConfig } from './shared/docs.ts';

/** The shared layer's Tailwind, which the docs layer's stylesheet takes in, so it builds once. */
const UI_CSS = createRequire(import.meta.url).resolve('@magicians/ui/app/theme/main.css');

/** The site's books, as its config names them, once Nuxt has read it. */
let docs: DocsConfig | undefined;

/** Every Markdown file in `folder` and below, without installed packages and hidden folders. */
function markdownIn(folder: string): string[] {
  if (!existsSync(folder)) {
    return [];
  }
  return readdirSync(folder, { withFileTypes: true }).flatMap((entry) => {
    const path = join(folder, entry.name);
    if (entry.isDirectory()) {
      return entry.name === 'node_modules' || entry.name.startsWith('.') ? [] : markdownIn(path);
    }
    return entry.name.endsWith('.md') ? [path] : [];
  });
}

/** Leaves out the shared layer's stylesheet, and keeps the books that the config names. */
function takeConfig(nuxt: Nuxt): void {
  nuxt.options.css = nuxt.options.css.filter((sheet) => sheet !== UI_CSS);
  docs = nuxt.options.runtimeConfig.docs;
}

/** A saved document reloads the open page, as a saved page of the site does. */
function reloadOnSavedDocument(
  ...[server, { isClient }]: Parameters<NuxtHooks['vite:serverCreated']>
): void {
  if (!isClient || !docs) {
    return;
  }
  const files = Object.values(docs.books).flatMap((book) => markdownIn(book.root));
  server.watcher.add(files);
  server.watcher.on('all', (_event, file) => {
    if (files.includes(file)) {
      server.ws.send({ type: 'full-reload' });
    }
  });
}

/**
 * The site serves each folder of files that its config names, at the path that it names it by. Nuxt
 * makes its server before it is ready, so this reads the config itself.
 */
function serveFolders(config: Parameters<NuxtHooks['nitro:config']>[0]): void {
  const assets = servedAssets(useNuxt().options.runtimeConfig.docs);
  config.publicAssets = [...(config.publicAssets ?? []), ...assets];
}

/** `nuxt generate` stops on a site with no page at `/`, before Nuxt's own error, which names no cause. */
function stopWithNoRootPage({ failedRoutes }: Parameters<NitroHooks['prerender:done']>[0]): void {
  const error = noRootPageError(failedRoutes);
  if (error) {
    throw error;
  }
}

/** `nuxt generate` writes search's file with the pages, once every link leads somewhere. */
function generateSite(...[nitro]: Parameters<NuxtHooks['nitro:init']>): void {
  nitro.hooks.hook('prerender:routes', (routes) => prerenderRoutes(docs, routes, readDocument));
  nitro.hooks.hook('prerender:done', stopWithNoRootPage);
}

/**
 * A docs site: every page of the books a site's `runtimeConfig.docs` names, read from where the
 * compile wrote them, with the navigation, search, each page's headings and the pages around it.
 * `nuxt generate` prerenders every page the navigation links, and search's file, for a static
 * host. It fails when a link leads nowhere.
 */
export default defineNuxtConfig({
  extends: ['@magicians/ui'],
  compatibilityDate: '2026-10-01',
  devtools: { enabled: false },
  app: { head: { htmlAttrs: { lang: 'en' } } },
  // Nuxt UI's navigation, contents, pages around and search, with no content module.
  ui: { content: true },
  css: [fileURLToPath(new URL('./app/assets/css/main.css', import.meta.url))],
  // Each component and server function is imported where it is used, never registered for all.
  components: false,
  hooks: {
    ready: takeConfig,
    'vite:serverCreated': reloadOnSavedDocument,
    'nitro:config': serveFolders,
    'nitro:init': generateSite,
  },
  // Light or dark as the reader's system is, until they choose.
  colorMode: { preference: 'system', fallback: 'light' },
  nitro: { preset: 'static', prerender: { crawlLinks: true }, imports: false },
  // Icons ship with the pages: the site fetches nothing from an icon service.
  icon: { provider: 'none', fallbackToApi: false, clientBundle: { scan: true } },
});
