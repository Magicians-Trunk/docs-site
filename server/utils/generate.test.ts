import { resolve } from 'node:path';
import { describe, expect, it } from 'vite-plus/test';
import { SEARCH_FILE } from '../../shared/docs.ts';
import type { DocsConfig } from '../../shared/docs.ts';
import { noRootPageError, prerenderRoutes, servedAssets } from './generate.ts';

const CONFIG: DocsConfig = {
  origin: 'https://docs.test',
  books: { '': { root: '/book', entries: ['README.md'], split: false } },
};

/** The routes `nuxt generate` starts from, once the site with `readme` as its one page adds its own. */
function generated(readme: string): string[] {
  const routes = new Set(['/']);
  prerenderRoutes(CONFIG, routes, (file) => (file === '/book/README.md' ? readme : undefined));
  return [...routes];
}

/** `nuxt generate`'s start, on a site with one page whose releases follow `page`. */
const releasing = (page: string) => () =>
  prerenderRoutes(
    { ...CONFIG, releases: { repository: 'owner/app', page } },
    new Set(),
    () => '# Home',
  );

/**
 * `nuxt generate`'s start, on a site that serves `/built` at `/app/demo/`, with `readme` as its
 * first page and the files at `paths`.
 */
const serving = (readme: string, paths: string[]) => () =>
  prerenderRoutes({ ...CONFIG, served: { '/app/demo/': '/built' } }, new Set(), (file) =>
    file === '/book/README.md' ? readme : paths.includes(file) ? '' : undefined,
  );

/** `nuxt generate`'s start, on a site of one page that serves files at `path`. */
const servingAt = (path: `/${string}/`) => () =>
  prerenderRoutes({ ...CONFIG, served: { [path]: '/built' } }, new Set(), () => '# Home');

/** The error of a route that `nuxt generate` could not write, as Nitro gives it. */
const failed = (statusCode: number) =>
  Object.assign(new Error('Failed'), { statusCode, statusMessage: 'Failed' });

describe('the files that Nitro serves', () => {
  it('are each folder that the site names, at its path', () => {
    const served = { '/app/demo/': '/built', '/other/': '/more' } as const;
    expect(servedAssets({ ...CONFIG, served })).toEqual([
      { baseURL: '/app/demo/', dir: '/built' },
      { baseURL: '/other/', dir: '/more' },
    ]);
  });

  it('are in the folder that a relative path names from the working directory, as a book is', () => {
    const served = { '/app/demo/': '../built' } as const;
    const dir = resolve('../built');
    expect(servedAssets({ ...CONFIG, served })).toEqual([{ baseURL: '/app/demo/', dir }]);
    expect(() =>
      prerenderRoutes({ ...CONFIG, served }, new Set(), (file) =>
        file === '/book/README.md' ? '# Home' : undefined,
      ),
    ).toThrow(`The site serves /app/demo/ from ${dir}, which has no index.html.`);
  });

  it('are none on a site that names no folder, or no books', () => {
    expect(servedAssets(CONFIG)).toEqual([]);
    expect(servedAssets(undefined)).toEqual([]);
  });
});

describe('nuxt generate', () => {
  it('writes search’s file with the pages, when every link leads somewhere', () => {
    expect(generated('# Home\n\n## Part\n\nSee [the part](#part).')).toEqual(['/', SEARCH_FILE]);
  });

  it('starts from the first page too, when no book puts a page at /', () => {
    const books = { '/a guide': CONFIG.books['']! };
    const routes = new Set(['/']);
    prerenderRoutes({ ...CONFIG, books }, routes, () => '# Guide');
    expect([...routes]).toEqual(['/', '/a%20guide', SEARCH_FILE]);
  });

  it('starts from no page of a site whose entry files are missing', () => {
    const routes = new Set(['/']);
    prerenderRoutes(CONFIG, routes, () => undefined);
    expect([...routes]).toEqual(['/', SEARCH_FILE]);
  });

  it('stops when no page is at /, and says how to put one there', () => {
    expect(noRootPageError([{ route: '/', error: failed(404) }])?.message).toBe(
      "No book puts a page at /, the top of the site. In runtimeConfig.docs.books, give one book the path '', with the README.md of its root in its entries. Or set a route rule for / that redirects to a page of the site.",
    );
  });

  it('leaves each other failed page, and another error at /, to Nuxt', () => {
    expect(noRootPageError([])).toBeUndefined();
    expect(noRootPageError([{ route: '/guide', error: failed(404) }])).toBeUndefined();
    expect(noRootPageError([{ route: '/', error: failed(500) }])).toBeUndefined();
  });

  it('stops on a link that leads nowhere, and names it', () => {
    expect(() => generated('# Home\n\nSee [gone](gone.md).')).toThrow(
      '1 link leads to no page or heading of the site:\n* / links gone.md: no page',
    );
  });

  it('stops when the releases follow a page the site does not have', () => {
    expect(releasing('/download')).toThrow(
      'The releases follow /download, which is no page of the site. Set releases.page to the path of one of its pages.',
    );
    expect(releasing('/')).not.toThrow();
  });

  it('stops when a path that the site serves has no files, and names the folder', () => {
    expect(serving('# Home', ['/built/index.html'])).not.toThrow();
    expect(serving('# Home', [])).toThrow(
      'The site serves /app/demo/ from /built, which has no index.html. Build its files first.',
    );
  });

  it('stops when a page of the site is at a path that it serves, or under it', () => {
    const built = ['/built/index.html'];
    expect(serving('# Home\n\n[Demo](app/demo.md)', [...built, '/book/app/demo.md'])).toThrow(
      'The site serves /app/demo/, and its page "Demo" is there too, at /app/demo. Serve the files at another path, or rename the page.',
    );
    expect(
      serving('# Home\n\n[Part](app/demo/part.md)', [...built, '/book/app/demo/part.md']),
    ).toThrow('its page "Part" is there too, at /app/demo/part.');
    expect(
      serving('# Home\n\n[Demos](app/demos.md)', [...built, '/book/app/demos.md']),
    ).not.toThrow();
  });

  it('stops when a path that the site serves is over one of the site’s own routes, or under it', () => {
    for (const [path, own] of [
      ['/api/', '/api/docs/'],
      ['/api/docs/search.json/', '/api/docs/'],
      ['/_nuxt/', '/_nuxt/'],
      ['/_fonts/', '/_fonts/'],
    ] as const) {
      expect(servingAt(path)).toThrow(
        `The site serves ${path}, and its own files are at ${own}. Serve the files at another path.`,
      );
    }
    expect(servingAt('/apis/')).not.toThrow();
  });

  it('stops when a path that the site serves can leave the folder of the site', () => {
    for (const path of ['/../out/', '/app/../../out/', '/app/./demo/', '/app//demo/'] as const) {
      expect(servingAt(path)).toThrow(
        `The site serves ${path}, which has an empty, "." or ".." part. Name each folder of the path.`,
      );
    }
    expect(servingAt('/app/..demo/')).not.toThrow();
  });

  it('stops when the site sets no runtimeConfig.docs, and says what to set', () => {
    expect(() => prerenderRoutes(undefined, new Set(), () => '# Home')).toThrow(
      'The site names no books: its nuxt.config.ts sets no runtimeConfig.docs. Set runtimeConfig.docs, with its origin and books.',
    );
  });

  it.each([
    ['empty', { ...CONFIG, books: {} }],
    ['missing', { origin: CONFIG.origin }],
  ])('stops when books is %s, and says how to name a book', (_, config) => {
    expect(() => prerenderRoutes(config, new Set(), () => '# Home')).toThrow(
      'The site names no books: runtimeConfig.docs.books is empty in its nuxt.config.ts. Name a book in runtimeConfig.docs.books, by the path that its pages are under. See the README of @magicians/docs-site.',
    );
  });
});
