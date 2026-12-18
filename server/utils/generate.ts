import { SEARCH_FILE } from '../../shared/docs.ts';
import type { DocsConfig } from '../../shared/docs.ts';
import { buildSite, deadLinksError } from './site.ts';
import type { Read } from './site.ts';

/**
 * Adds search's file to the routes `nuxt generate` starts from, since no link names it. It throws
 * before any page is written when the site names no books, when a link on the site leads to no
 * page or heading, or when the releases follow a page the site does not have.
 */
export function prerenderRoutes(
  config: DocsConfig | undefined,
  routes: Set<string>,
  read: Read,
): void {
  if (!config) {
    throw new Error('The site names no books: its nuxt.config.ts sets no runtimeConfig.docs.');
  }
  const site = buildSite(config, read);
  const error = deadLinksError(site);
  if (error) {
    throw error;
  }
  const releases = config.releases?.page;
  if (releases !== undefined && !site.pages.some((page) => page.route === releases)) {
    throw new Error(
      `The releases follow ${releases}, which is no page of the site. Set releases.page to the path of one of its pages.`,
    );
  }
  routes.add(SEARCH_FILE);
}
