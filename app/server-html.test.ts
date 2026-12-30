import { registerEndpoint } from '@nuxt/test-utils/runtime';
import { flushPromises } from '@vue/test-utils';
import { afterEach, describe, expect, it } from 'vite-plus/test';
import { createSSRApp, h } from 'vue';
import { renderToString } from 'vue/server-renderer';
import { clearNuxtData, clearNuxtState, useNuxtApp, useRouter } from '#imports';
import { siteMap } from '../server/utils/site-pages.ts';
import { buildSite } from '../server/utils/site.ts';
import type { ReleasesReading } from '../shared/docs.ts';
import { serve } from '../testing/crawl.ts';
import App from './app.vue';

const FILES: Record<string, string> = {
  '/book/README.md': '# Home\n\n## First part\n\nWords.\n\n* [Get it](get.md)',
  '/book/get.md': '# Get it\n\n## Before you start',
};
const site = buildSite(
  {
    origin: 'https://docs.test',
    books: { '': { root: '/book', entries: ['README.md'], split: false } },
  },
  (file) => FILES[file],
);
const RELEASES: ReleasesReading = {
  anchors: { download: 'download', changes: 'what-changed' },
  releases: [
    {
      id: 'v1',
      name: 'Version 1',
      published: '1 May 2026',
      prerelease: false,
      url: 'https://example.com/v1',
      notes: '',
      downloads: [],
      files: [],
    },
  ],
};

/** What On this page lists in the HTML that the server sends for `route`, before any script runs. */
async function listed(route: string): Promise<string[]> {
  await useRouter().push(route);
  const { vueApp } = useNuxtApp();
  const server = createSSRApp({ render: () => h(App) });
  // eslint-disable-next-line no-underscore-dangle -- What Nuxt gives its app. Vue has no public way to share it with another app.
  const [own, nuxts] = [server._context, vueApp._context];
  Object.assign(own, { ...nuxts, app: server, provides: { ...nuxts.provides } });
  const page = document.createElement('div');
  page.innerHTML = await renderToString(server);
  const links = page.querySelectorAll('[data-group=contents] [data-slot=content] a');
  return [...new Set([...links].map((link) => link.textContent.trim()))];
}

afterEach(async () => {
  await flushPromises();
  clearNuxtData();
  clearNuxtState(['docs-shown-headings']);
});

describe('On this page, in the HTML that the server sends', () => {
  it('lists the headings of the page', async () => {
    serve(site);
    expect(await listed('/')).toEqual(['First part']);
  });

  it('lists the headings of the releases after those of their page', async () => {
    serve(site);
    registerEndpoint('/api/docs/site', () => siteMap(site, '/get'));
    registerEndpoint('/api/docs/releases', () => RELEASES);
    expect(await listed('/get')).toEqual([
      'Before you start',
      'Download',
      'What changed',
      'Version 1',
    ]);
  });
});
