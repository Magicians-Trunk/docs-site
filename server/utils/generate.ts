import { join, posix, resolve } from 'node:path';
import type { PrerenderRoute } from 'nitropack/types';
import { withoutTrailingSlash } from 'ufo';
import { SEARCH_FILE, SITEMAP_FILE } from '../../shared/docs.ts';
import type { DocsConfig } from '../../shared/docs.ts';
import { deadLinksError, sharedPathError, unmatchedNameError } from './site-errors.ts';
import { buildSite } from './site.ts';
import type { Read, Site } from './site.ts';

/**
 * Files that Nitro serves: their path on the site, and the folder that holds them.
 *
 * @public
 */
export interface ServedAsset {
  baseURL: string;
  dir: string;
}

/**
 * The files that the site serves and that are no page, as Nitro's `publicAssets` names them. A
 * relative folder resolves from the working directory, as a book's `root` does. Nitro resolves one
 * from the site's `server` folder, so each folder here is absolute.
 */
export function servedAssets(config: DocsConfig | undefined): ServedAsset[] {
  return Object.entries(config?.served ?? {}).map(([baseURL, folder]) => ({
    baseURL,
    dir: resolve(folder),
  }));
}

/** Where the site's own files are: its data and search's file, its scripts and styles, and its fonts. */
const OWN = ['/api/docs/', '/_nuxt/', '/_fonts/'];

/**
 * Why `nuxt generate` stops on what the site serves: a path that can leave the site's folder, one
 * over the site's own files or under them, a page of the site at a served path, or under it, or a
 * folder with no `index.html` to open there.
 */
function servedError(config: DocsConfig, site: Site, read: Read): Error | undefined {
  for (const { baseURL: path, dir: folder } of servedAssets(config)) {
    if (posix.normalize(path) !== path) {
      return new Error(
        `The site serves ${path}, which has an empty, "." or ".." part. Name each folder of the path.`,
      );
    }
    const own = OWN.find((each) => each.startsWith(path) || path.startsWith(each));
    if (own) {
      return new Error(
        `The site serves ${path}, and its own files are at ${own}. Serve the files at another path.`,
      );
    }
    const page = site.pages.find(({ route }) => `${withoutTrailingSlash(route)}/`.startsWith(path));
    if (page) {
      return new Error(
        `The site serves ${path}, and its page "${page.title}" is there too, at ${page.route}. Serve the files at another path, or rename the page.`,
      );
    }
    if (read(join(folder, 'index.html')) === undefined) {
      return new Error(
        `The site serves ${path} from ${folder}, which has no index.html. Build its files first.`,
      );
    }
  }
  return undefined;
}

/** A site's config as Nuxt loads it, with no typecheck, so `books` can be missing. */
export type LoadedConfig = Omit<DocsConfig, 'books'> & Partial<Pick<DocsConfig, 'books'>>;

/**
 * Adds search's file and the sitemap to the routes `nuxt generate` starts from, since no link names
 * them. On a static build it adds the first page too when no page is at `/`, since a redirect there
 * holds no link to crawl. A build for a server renders each page as a reader opens it. It throws
 * before any page is written when the site names no books, when a book names a file to split that is
 * none of its documents, when two pages are at one path, when a
 * link on the site leads to no page or heading, when it can't serve files at a path that the site
 * names, or when the releases follow a page the site does not have.
 */
export function prerenderRoutes(
  loaded: LoadedConfig | undefined,
  routes: Set<string>,
  read: Read,
  isStatic: boolean,
): void {
  if (!loaded) {
    throw new Error(
      'The site names no books: its nuxt.config.ts sets no runtimeConfig.docs. Set runtimeConfig.docs, with its origin and books.',
    );
  }
  const { books = {} } = loaded;
  if (Object.keys(books).length === 0) {
    throw new Error(
      'The site names no books: runtimeConfig.docs.books is empty in its nuxt.config.ts. Name a book in runtimeConfig.docs.books, by the path that its pages are under. See the README of @magicians/docs-site.',
    );
  }
  const config = { ...loaded, books };
  const site = buildSite(config, read);
  const error =
    unmatchedNameError(config, site) ??
    sharedPathError(site) ??
    deadLinksError(site) ??
    servedError(config, site, read);
  if (error) {
    throw error;
  }
  const releases = config.releases?.page;
  if (releases !== undefined && !site.pages.some((page) => page.route === releases)) {
    throw new Error(
      `The releases follow ${releases}, which is no page of the site. Set releases.page to the path of one of its pages.`,
    );
  }
  const [first] = site.pages;
  if (isStatic && first && !site.pages.some((page) => page.route === '/')) {
    routes.add(encodeURI(first.route));
  }
  routes.add(SEARCH_FILE);
  routes.add(SITEMAP_FILE);
}

/** The status of a path that has no page. */
const NOT_FOUND = 404;

/** The paths of a book whose pages are at the top of the site. */
const TOP = ['', '/'];

/**
 * Stops `nuxt generate` on a site with no page at `/`, from the routes that failed, unless the site
 * sets Nitro's `failOnError` to false. It reads what the build found there, since a route rule or a
 * page of the site's own can answer `/` too. The error names each missing entry file of a book at the
 * top of the site.
 */
export function stopOnNoRootPage(
  failOnError: boolean,
  books: DocsConfig['books'],
  failed: readonly Pick<PrerenderRoute, 'route' | 'error'>[],
  read: Read,
): void {
  if (
    !failOnError ||
    !failed.some(({ route, error }) => route === '/' && error?.statusCode === NOT_FOUND)
  ) {
    return;
  }
  for (const [path, { root, entries }] of Object.entries(books)) {
    const missing = entries
      .map((entry) => resolve(root, entry))
      .filter((file) => TOP.includes(path) && read(file) === undefined);
    if (missing.length > 0) {
      throw new Error(
        `No page is at /, the top of the site. In runtimeConfig.docs.books, these entry files of the book at the path '${path}' are missing: ${missing.join(', ')}. Correct the book's root or entries, or run the compile that writes the files.`,
      );
    }
  }
  throw new Error(
    "No book puts a page at /, the top of the site. In runtimeConfig.docs.books, give one book the path '', with the README.md of its root in its entries. Or set a route rule for / that redirects to a page of the site.",
  );
}
