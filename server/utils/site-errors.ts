import type { Page, Site } from './site.ts';

/**
 * Why `nuxt generate` stops on two pages at one path, where one would hide the other. A folder that a
 * book leaves out of its paths can put a page beside one with the same name.
 */
export function sharedPathError({ pages }: Site): Error | undefined {
  const at = new Map<string, Page>();
  for (const page of pages) {
    const other = at.get(page.route);
    if (other) {
      const [first, second] = [other, page].map(
        ({ title, source }) => `"${title}" of ${source.file}`,
      );
      return new Error(
        `Two pages of the site are at ${page.route}: ${first}, and ${second}. Rename one of them.`,
      );
    }
    at.set(page.route, page);
  }
  return undefined;
}

/**
 * Why `nuxt generate` stops: each link of the site that leads to no page or heading, with the page
 * it is on. A link that leads nowhere shows as its text, so a reader could not follow it.
 */
export function deadLinksError(site: Site): Error | undefined {
  const { dead } = site;
  if (dead.length === 0) {
    return undefined;
  }
  const count = dead.length === 1 ? '1 link leads' : `${dead.length} links lead`;
  const lines = dead.map(({ route, url, reason }) => `* ${route} links ${url}: ${reason}`);
  return new Error([`${count} to no page or heading of the site:`, ...lines].join('\n'));
}
