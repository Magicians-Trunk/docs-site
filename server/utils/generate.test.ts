import { describe, expect, it } from 'vite-plus/test';
import { SEARCH_FILE } from '../../shared/docs.ts';
import type { DocsConfig } from '../../shared/docs.ts';
import { prerenderRoutes } from './generate.ts';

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

describe('nuxt generate', () => {
  it('writes search’s file with the pages, when every link leads somewhere', () => {
    expect(generated('# Home\n\n## Part\n\nSee [the part](#part).')).toEqual(['/', SEARCH_FILE]);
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

  it('stops when the site names no books', () => {
    expect(() => prerenderRoutes(undefined, new Set(), () => '# Home')).toThrow(
      'The site names no books',
    );
  });
});
