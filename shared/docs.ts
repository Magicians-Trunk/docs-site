/**
 * A set of compiled documents a site shows: the pages that its entry files lead to, through
 * each page's links to the pages in its own folder and below, as a compiled table of contents
 * lists them, in the order the compile wrote them.
 */
export interface Book {
  /** The folder every file is under, and that relative links resolve inside. */
  root: string;
  /** The files that the pages start from, relative to `root`, in order. */
  entries: string[];
  /**
   * Whether each file is split into pages at its headings, as a README that holds a whole guide. A
   * list names the files that are, relative to `root`, and leaves every other whole.
   */
  split: boolean | string[];
  /**
   * The split files that a page of their own also holds whole, by the file, relative to `root`. That
   * page is the last of the file's pages. Search leaves it out, and search engines get the address of
   * the file's first page for it.
   */
  whole?: Record<string, WholePage>;
  /** The file, relative to `root`, whose page is at the book's own path, as a `README.md`'s is. */
  front?: string;
  /**
   * A folder of `root` that the paths of its pages leave out: with `docs`, the page of
   * `docs/install.md` is at `install` under the book's path.
   */
  leaveOut?: string;
  /**
   * The folder of the package that the book documents, as the site installs it. Each page of the
   * book shows the version in the `package.json` there. A book without this setting shows none.
   */
  package?: string;
}

/**
 * A page that holds a split file whole: its path under the book's own, and its title.
 *
 * @public
 */
export interface WholePage {
  path: string;
  title: string;
}

/** The package that a book documents, at the version that its pages show. */
export interface DocumentedPackage {
  name: string;
  version: string;
}

/**
 * The name of the `<meta>` tag that holds the version of a page's package, for a machine to read. It
 * is the name that DocSearch gives the version of a docs page.
 */
export const VERSION_META = 'docsearch:version';

/**
 * What a site shows: its own address, which its documents link it by, and its books, in order,
 * by the path their pages are under: empty for the top of the site.
 */
export interface DocsConfig {
  origin: string;
  books: Record<string, Book>;
  /** The site's name. A site without this setting takes the title of its first page. */
  title?: string;
  /**
   * What the site serves that is no page of it, such as the static build of an app: each folder of
   * files, by the path that its files are under. The path starts and ends with a slash, since the
   * relative links of the folder's `index.html` resolve from there. A relative folder resolves from
   * the working directory, as a book's `root` does.
   */
  served?: Record<`/${string}/`, string>;
  /**
   * Whether the site keeps the pages that a reader opens in tabs. The first page's tab is always the
   * first, and stays. A site without this setting has one tab, for the page that shows.
   */
  tabs?: boolean;
  /**
   * Whether the site draws its first page itself, with a page of its own for `/`. That page has no
   * headings to list, so it has no On this page, and the page takes its room.
   */
  ownFront?: boolean;
  /** Where the site's app is released. A site without this setting lists no releases. */
  releases?: ReleasesConfig;
}

/**
 * Where a site's app is released: the GitHub repository whose GitHub Releases hold its packages and
 * notes, as `owner/name`, and the Homebrew cask that installs it, when there is one. The releases
 * show after the page at `page`, the path of a page of the site. An app with no public repository
 * names none, and the page then says that there is no release.
 */
export interface ReleasesConfig {
  repository?: string;
  page: string;
  cask?: string;
}

/** Where the list of the site's pages for search engines is, as its `robots.txt` or an engine names it. */
export const SITEMAP_FILE = '/sitemap.xml';

/** Where search's one file is: `nuxt generate` writes it, and search loads it. */
export const SEARCH_FILE = '/api/docs/search.json';

/**
 * A link in the site's navigation: a page, which may lead a group of pages, or a group that a
 * heading of a page leads, which links to that heading and is no page of its own.
 */
export interface NavItem {
  title: string;
  path: string;
  heading?: boolean;
  children?: NavItem[];
  /** The package that this page and every page under it document, on a link at the top. */
  package?: DocumentedPackage;
}

/** A part of a page as search finds it: the page itself at level 1, or one of its sections. */
export interface SearchFile {
  /** The page's path, with the section's anchor after `#`. */
  id: string;
  title: string;
  /** The headings the section is under, the page's own first. */
  titles: string[];
  level: number;
  content: string;
}

/** A heading in a page's list of what it holds, with the headings under it. */
export interface TocLink {
  id: string;
  text: string;
  depth: number;
  children?: TocLink[];
}

/**
 * What every page shows of the site: its name and its navigation. What search looks through comes
 * apart, once, so no page carries it.
 */
export interface SiteMap {
  title: string;
  navigation: NavItem[];
  /** The paths that the site serves and that are no page, on a site that names any. */
  served?: string[];
  /** Whether the pages that a reader opens stay in tabs, on a site that keeps them. */
  tabs?: boolean;
  /** Whether the site draws its first page itself, on a site that does. */
  ownFront?: boolean;
  /** The path of the page that the releases follow, on a site that lists them. */
  releases?: string;
}

/**
 * Whether `href`, a link on the site, leads to one of the `served` paths, which the site serves and
 * which are no page. The link has the path's slash at its end, and can add a query or an anchor.
 */
export const leadsToServed = (served: string[] | undefined, href: string): boolean =>
  served?.includes(href.replace(/[?#].*$/, '')) ?? false;

/** One page: its title, its HTML, its headings, and the pages before and after it. */
export interface PageReading {
  title: string;
  /** Its full address, which a search engine takes as the page's one address. */
  address: string;
  html: string;
  toc: TocLink[];
  surround: [NavItem | null, NavItem | null];
}

/**
 * A file of a release, by its name.
 *
 * @public
 */
export interface ReleaseFile {
  name: string;
  url: string;
}

/** A package of a release that a reader downloads: the system it is for, its chip, and its file. */
export interface Download {
  system: 'mac' | 'windows' | 'linux';
  chip: 'arm64' | 'x64';
  file: string;
  url: string;
}

/** One release, as the site lists it: its notes as HTML, and the packages it carries. */
export interface ReleaseReading {
  /** The anchor of its heading. */
  id: string;
  name: string;
  /** The day GitHub published it, as a reader reads a date. */
  published: string;
  prerelease: boolean;
  /** Its page on GitHub, which lists every file it holds. */
  url: string;
  notes: string;
  downloads: Download[];
  /** Every file the release holds, the downloads included. */
  files: ReleaseFile[];
}

/** What the site shows of its releases: every published one, newest first, and the cask, if any. */
export interface ReleasesReading {
  releases: ReleaseReading[];
  /** The anchors of the Download and What changed headings, which no heading of the page has. */
  anchors: { download: string; changes: string };
  cask?: string;
}
