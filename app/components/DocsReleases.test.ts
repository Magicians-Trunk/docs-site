import { mountSuspended, registerEndpoint } from '@nuxt/test-utils/runtime';
import { afterEach, describe, expect, it } from 'vite-plus/test';
import { clearError, clearNuxtData, useError } from '#imports';
import type { ReleaseReading, ReleasesReading } from '../../shared/docs.ts';
import { buildSite } from '../../server/utils/site.ts';
import { siteMap } from '../../server/utils/site-pages.ts';
import { serve } from '../../testing/crawl.ts';
import App from '../app.vue';

/** A site whose second page, Download, is the page its releases follow. */
const FILES: Record<string, string> = {
  '/book/README.md': '# GrimSpec\n\n* [Download](download.md)',
  '/book/download.md': '# Download GrimSpec\n\n## Systems\n\nIt runs on a Mac.',
};
const site = buildSite(
  {
    origin: 'https://docs.test',
    books: { '': { root: '/book', entries: ['README.md'], split: false } },
  },
  (file) => FILES[file],
);

/** A release, recorded as the server reads it, with `changes` over its fields. */
function release(changes: Partial<ReleaseReading> = {}): ReleaseReading {
  return {
    id: 'grimspec-v020',
    name: 'GrimSpec 0.2.0',
    published: '5 December 2026',
    prerelease: false,
    url: 'https://github.com/owner/grimspec/releases/tag/grimspec-v0.2.0',
    notes: '<p>Compile keeps links.</p>',
    downloads: [
      { system: 'mac', chip: 'arm64', file: 'GrimSpec-0.2.0-arm64.dmg', url: 'https://dl.test/a' },
      { system: 'mac', chip: 'x64', file: 'GrimSpec-0.2.0.dmg', url: 'https://dl.test/b' },
    ],
    files: [
      { name: 'GrimSpec-0.2.0-arm64.dmg', url: 'https://dl.test/a' },
      { name: 'GrimSpec-0.2.0.dmg', url: 'https://dl.test/b' },
      { name: 'latest-mac.yml', url: 'https://dl.test/c' },
    ],
    ...changes,
  };
}

const mounted: { unmount: () => void }[] = [];

/** The page at `route`, on the site whose releases follow /download, with `reading` as them. */
async function pageAt(
  route: string,
  reading: Omit<ReleasesReading, 'anchors'> | Response,
  anchors = { download: 'download', changes: 'what-changed' },
) {
  serve(site);
  registerEndpoint('/api/docs/site', () => siteMap(site, '/download'));
  registerEndpoint('/api/docs/releases', () =>
    reading instanceof Response ? reading : { ...reading, anchors },
  );
  const page = await mountSuspended(App, { route });
  mounted.push(page);
  return page;
}

afterEach(() => {
  for (const page of mounted.splice(0)) {
    page.unmount();
  }
  clearNuxtData();
});

describe('the releases', () => {
  it('follow their page: the latest release’s downloads, its files and the cask, then what changed', async () => {
    const page = await pageAt('/download', {
      cask: 'grimspec',
      releases: [
        release({ id: 'v3', name: 'GrimSpec 0.3.0-rc.1', prerelease: true, downloads: [] }),
        release(),
      ],
    });
    const article = page.find('[role=main] article');
    expect(article.find('h1').text()).toBe('Download GrimSpec');
    expect(article.find('#download + p').text()).toBe('GrimSpec 0.2.0, published 5 December 2026.');
    const downloads = article.findAll('.doc-downloads a');
    expect(downloads.map((each) => [each.text(), each.attributes('href')])).toEqual([
      ['Mac with Apple silicon', 'https://dl.test/a'],
      ['Mac with an Intel chip', 'https://dl.test/b'],
    ]);
    expect(downloads[0]!.attributes('title')).toBe('Downloads GrimSpec-0.2.0-arm64.dmg');
    expect(article.find('pre code').text()).toBe('brew install --cask grimspec');
    expect(article.text()).toContain('On a Mac, Homebrew installs the latest release too:');
    const files = article.findAll('li a[title="Downloads the file"]');
    expect(files.map((each) => [each.text(), each.attributes('href')])).toEqual([
      ['GrimSpec-0.2.0-arm64.dmg', 'https://dl.test/a'],
      ['GrimSpec-0.2.0.dmg', 'https://dl.test/b'],
      ['latest-mac.yml', 'https://dl.test/c'],
    ]);
    expect(article.findAll('h3').map((each) => each.text())).toEqual([
      'GrimSpec 0.3.0-rc.1',
      'GrimSpec 0.2.0',
    ]);
    expect(article.find('#v3 + div').text()).toContain('Pre-release');
    const own = article.find('a[title="Opens the release\'s own page, with every file it holds"]');
    expect(own.attributes('href')).toBe(release().url);
    expect(article.text()).toContain('Compile keeps links.');
  });

  it('list their headings in On this page after the page’s own', async () => {
    const page = await pageAt('/download', { releases: [release()] });
    const shown = (id: string) => page.find(`[role=complementary] a[href="#${id}"]`).text();
    expect(['systems', 'download', 'what-changed', 'grimspec-v020'].map(shown)).toEqual([
      'Systems',
      'Download',
      'What changed',
      'GrimSpec 0.2.0',
    ]);
  });

  it('offer no Homebrew command when the site names no cask', async () => {
    const page = await pageAt('/download', { releases: [release()] });
    expect(page.find('[role=main] article pre').exists()).toBe(false);
  });

  it('take the anchors the server gives their headings, clear of the page’s own', async () => {
    const page = await pageAt(
      '/download',
      { releases: [release()] },
      {
        download: 'download-1',
        changes: 'what-changed-1',
      },
    );
    const article = page.find('[role=main] article');
    expect(article.find('h2#download-1 a').attributes('href')).toBe('#download-1');
    expect(article.find('h2#what-changed-1 a').attributes('href')).toBe('#what-changed-1');
    const shown = page.find('[role=complementary] a[href="#download-1"]');
    expect(shown.text()).toBe('Download');
  });

  it('show on no other page', async () => {
    const page = await pageAt('/', { releases: [release()] });
    expect(page.find('#download').exists()).toBe(false);
  });

  it('offer a pre-release’s downloads while there is no release, and say what it lacks', async () => {
    const page = await pageAt('/download', {
      releases: [release({ prerelease: true, downloads: [], files: [], notes: '' })],
    });
    const article = page.find('[role=main] article');
    expect(article.text()).toContain('GrimSpec 0.2.0, published 5 December 2026.');
    expect(article.text()).toContain('The release has no package to download.');
    expect(article.text()).toContain('The release has no notes.');
    expect(article.find('li a').exists()).toBe(false);
  });

  it('say so when there is no published release', async () => {
    const page = await pageAt('/download', { releases: [] });
    expect(page.find('[role=main] article').text()).toContain('There is no published release.');
    expect(page.find('#download').exists()).toBe(false);
  });

  it('fail the page, and say why, when they fail to load', async () => {
    await pageAt('/download', new Response(null, { status: 500, statusText: 'Down' })).catch(
      () => undefined,
    );
    expect(useError().value).toMatchObject({
      statusCode: 502,
      statusMessage: 'The releases failed to load',
    });
    await clearError();
  });
});
