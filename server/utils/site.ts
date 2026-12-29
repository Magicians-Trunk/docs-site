import { basename, dirname, join, posix, relative, resolve, sep } from 'node:path';
import type { Root, RootContent } from 'mdast';
import { withoutTrailingSlash } from 'ufo';
import { leadsToServed } from '../../shared/docs.ts';
import type { Book, DocsConfig, DocumentedPackage, NavItem } from '../../shared/docs.ts';
import { anchor, linksOf, parse, textOf } from './markdown.ts';
import type { Anchor } from './markdown.ts';

/**
 * A compiled document, read and parsed, with its headings' anchors.
 *
 * @public
 */
export interface Source {
  file: string;
  root: Root;
  anchors: Anchor[];
}

/** A document of a book, with the title its table of contents gives it, when one lists it. */
interface Found {
  source: Source;
  listed?: string;
}

/** A page of the site: a whole document, or one part of a document split at its headings. */
export interface Page {
  route: string;
  title: string;
  source: Source;
  nodes: RootContent[];
  /** Its own heading, when it has one at the top level. */
  heading?: Anchor;
  /** Every heading on the page. */
  anchors: Anchor[];
  /** How many levels its headings move up, so its own heading is its h1. */
  lift: number;
}

/**
 * A link that names nothing on the site, or a heading its page does not have.
 *
 * @public
 */
export interface DeadLink {
  route: string;
  url: string;
  reason: 'no page' | 'no heading';
}

/**
 * A site as its books make it: its name, every page, its navigation, where each link leads, and
 * each link that leads nowhere.
 */
export interface Site {
  title: string;
  pages: Page[];
  navigation: NavItem[];
  /** The paths that the site serves and that are no page. */
  served: string[];
  /** Every page's link as it resolves, or `null` where it names nothing on the site. */
  resolve: (page: Page, url: string) => string | null;
  dead: DeadLink[];
}

/** Reads a document by its full path, or gives nothing when there is none. */
export type Read = (file: string) => string | undefined;

/**
 * The package in `folder`, from its `package.json`, or nothing when there is none there, or it has no
 * name or version.
 */
function packageIn(folder: string, read: Read): DocumentedPackage | undefined {
  const text = read(join(folder, 'package.json'));
  if (text === undefined) {
    return undefined;
  }
  const { name, version }: Partial<DocumentedPackage> = JSON.parse(text);
  return name && version ? { name, version } : undefined;
}

const parsed = new Map<string, { text: string; source: Source }>();

/** The document at `file`, parsed once for each text it has. */
function sourceOf(file: string, read: Read): Source | undefined {
  const text = read(file);
  if (text === undefined) {
    return undefined;
  }
  const known = parsed.get(file);
  if (known?.text === text) {
    return known.source;
  }
  const root = parse(text);
  const source = { file, root, anchors: anchor(root) };
  parsed.set(file, { text, source });
  return source;
}

const SCHEME = /^[a-z][a-z\d+.-]*:/i;

/** `text` with its %-escapes decoded, or as it is when they are not well formed. */
function decoded(text: string, decode: (text: string) => string): string {
  try {
    return decode(text);
  } catch {
    return text;
  }
}

/** A link's path and anchor, as written: its anchor without the `#`. */
function split(url: string): [string, string] {
  const at = url.indexOf('#');
  return at < 0 ? [url, ''] : [url.slice(0, at), decoded(url.slice(at + 1), decodeURIComponent)];
}

/** Whether `file` is `folder` or under it. */
const within = (folder: string, file: string) => !relative(folder, file).startsWith('..');

/** The file a relative link from `from` names, or nothing for a link elsewhere. */
function fileLinked(from: string, url: string): string | undefined {
  const [path] = split(url);
  if (!path || SCHEME.test(path) || path.startsWith('/')) {
    return undefined;
  }
  return resolve(dirname(from), decoded(path, decodeURI));
}

/**
 * A book's documents in the order the compile wrote them: each entry, then the documents its
 * links name in its own folder and below, each followed the same way before the next. A document
 * that lists others keeps their order: a link to one of them from an earlier page doesn't move it up.
 * Only a README, which lists the pages of its own folder, does.
 */
function documentsOf(book: Book, read: Read): Found[] {
  const found = new Map<string, Found>();
  const visit = (file: string, listed?: string, above: ReadonlySet<string> = new Set()) => {
    const source = found.has(file) ? undefined : sourceOf(file, read);
    if (!source) {
      return;
    }
    found.set(file, { source, listed });
    const kept = basename(file) === 'README.md' ? new Set<string>() : above;
    const listing = linksOf(source.root).flatMap(({ url, text }) => {
      const target = fileLinked(file, url);
      return target?.endsWith('.md') && within(dirname(file), target) && !kept.has(target)
        ? [{ target, text }]
        : [];
    });
    const keeps = new Set([...above, ...listing.map(({ target }) => target)]);
    for (const { target, text } of listing) {
      visit(target, text, keeps);
    }
  };
  for (const entry of book.entries) {
    visit(join(book.root, entry));
  }
  return [...found.values()];
}

/** A book, with the path its pages are under. */
interface Placed extends Book {
  route: string;
}

/** A document's path on the site: its path in the book, where a README stands for its folder. */
function routeOf(book: Placed, file: string): string {
  const path = relative(book.root, file).split(sep).join('/').replace(/\.md$/, '');
  return withoutTrailingSlash(posix.join('/', book.route, path.replace(/(^|\/)README$/, '')));
}

/** The heading level a document splits into pages at: the shallowest it uses more than once. */
function splitLevel(anchors: Anchor[]): number {
  const counts = new Map<number, number>();
  for (const { heading } of anchors) {
    counts.set(heading.depth, (counts.get(heading.depth) ?? 0) + 1);
  }
  const repeated = [...counts].filter(([, count]) => count > 1).map(([depth]) => depth);
  return repeated.length > 0 ? Math.min(...repeated) : 0;
}

/**
 * A document's pages. Whole, its title is its top heading, or, with none, the title its table
 * of contents lists it by, as the compile names a page. Split, each heading at its split level
 * starts a page, which holds what follows up to the next. The first page also holds what comes
 * before its heading, and has the document's own path. Each other page has its heading's anchor
 * after that path.
 */
function pagesOf(book: Placed, { source, listed }: Found): Page[] {
  const route = routeOf(book, source.file);
  const { root, anchors } = source;
  if (!book.split || anchors.length === 0) {
    const heading = anchors.find((each) => each.heading.depth === 1);
    const [first] = anchors;
    const title = (heading ?? (listed ? undefined : first))?.heading;
    return [
      {
        route,
        title: title ? textOf(title) : (listed ?? basename(source.file, '.md')),
        source,
        nodes: root.children,
        heading,
        anchors,
        lift: 0,
      },
    ];
  }
  const level = splitLevel(anchors);
  const starts = anchors.filter(({ heading }, at) => at === 0 || heading.depth <= level);
  return starts.map((start, at) => {
    const from = at === 0 ? 0 : start.index;
    const to = starts[at + 1]?.index ?? root.children.length;
    return {
      route: at === 0 ? route : posix.join(route, start.id),
      title: textOf(start.heading),
      source,
      nodes: root.children.slice(from, to),
      heading: start,
      anchors: anchors.filter(({ index }) => index >= start.index && index < to),
      lift: start.heading.depth - 1,
    };
  });
}

const leaf = ({ title, route }: Page): NavItem => ({ title, path: route });

/**
 * Where a document lists the documents it links: the heading each one's first link sits under,
 * by file. It is empty unless the links sit under more than one heading. A heading that starts
 * one of the document's own pages leads no section.
 */
function sectionsOf(pages: Page[]): Map<string, Anchor> {
  const { source } = pages[0]!;
  const starts = new Set(pages.map((page) => page.heading));
  const under = new Map<string, Anchor | undefined>();
  let section: Anchor | undefined;
  source.root.children.forEach((node, index) => {
    const own = source.anchors.find((each) => each.index === index);
    if (own) {
      section = starts.has(own) ? undefined : own;
    }
    for (const { url } of linksOf(node)) {
      const file = fileLinked(source.file, url);
      if (file && !under.has(file)) {
        under.set(file, section);
      }
    }
  });
  const sections = new Map([...under].flatMap(([file, at]) => (at ? [[file, at] as const] : [])));
  return new Set(sections.values()).size > 1 ? sections : new Map();
}

/**
 * A book's navigation: each document a link, or a group of its pages when split, and each under
 * the README of the nearest folder above it that has one, after that README's own pages. A page
 * that leads a group is its group's row, and is not in it again. Where
 * that README lists its documents under more than one heading, each sits in a group that the
 * heading it is listed under names.
 */
function navigationOf(book: Book, documents: Page[][]): NavItem[] {
  const items = new Map<string, NavItem>();
  const byFile = new Map<string, Page[]>();
  for (const pages of documents) {
    const first = pages[0]!;
    const item =
      pages.length > 1 ? { ...leaf(first), children: pages.slice(1).map(leaf) } : leaf(first);
    items.set(first.source.file, item);
    byFile.set(first.source.file, pages);
  }
  const sections = new Map<string, Map<string, Anchor>>();
  const groups = new Map<Anchor, NavItem>();
  const top: NavItem[] = [];
  for (const [file, item] of items) {
    let folder = basename(file) === 'README.md' ? dirname(dirname(file)) : dirname(file);
    let readme: string | undefined;
    while (!readme && within(book.root, folder)) {
      const candidate = join(folder, 'README.md');
      if (items.has(candidate)) {
        readme = candidate;
      }
      folder = dirname(folder);
    }
    if (!readme) {
      top.push(item);
      continue;
    }
    const parent = items.get(readme)!;
    const pages = byFile.get(readme)!;
    if (!sections.has(readme)) {
      sections.set(readme, sectionsOf(pages));
    }
    const section = sections.get(readme)!.get(file);
    parent.children ??= [];
    if (!section) {
      parent.children.push(item);
      continue;
    }
    let group = groups.get(section);
    if (!group) {
      const holder = pages.find((page) => page.anchors.includes(section))!;
      group = {
        title: textOf(section.heading),
        path: `${holder.route}#${section.id}`,
        heading: true,
        children: [],
      };
      groups.set(section, group);
      parent.children.push(group);
    }
    group.children!.push(item);
  }
  return top;
}

/** The navigation's pages, in the order it shows them: each page, then the pages it leads. */
export const inOrder = (items: NavItem[]): NavItem[] =>
  items.flatMap(({ title, path, heading, children = [] }) => [
    ...(heading ? [] : [{ title, path }]),
    ...inOrder(children),
  ]);

/** Where a link leads: the path on the site, or `null`, and why when it falls short. */
interface Lead {
  link: string | null;
  dead?: DeadLink['reason'];
}

/**
 * The path on the site that `url` names, as it is written, when it is one of the `served` paths. It
 * keeps the slash at its end, and the query and the anchor, which the files there read.
 */
function servedAt(served: string[], origin: string, url: string): string | undefined {
  const address = url.startsWith(`${origin}/`) ? url.slice(origin.length) : url;
  return leadsToServed(served, address) ? address : undefined;
}

/**
 * The site the books make: every page, its navigation, and where each link on a page leads. A
 * link to the site's own address, or to a compiled document, leads to that page, at the heading
 * it names. A heading of the same document may be on another of its pages. A link to a path that
 * the site serves leads there. A relative `root` or `package` of a book resolves from the working
 * directory.
 */
export function buildSite(config: DocsConfig, read: Read): Site {
  const { origin, books: byPath } = config;
  const served = Object.keys(config.served ?? {});
  const books = Object.entries(byPath).map(([route, book]) => ({
    ...book,
    root: resolve(book.root),
    route,
  }));
  const documents = books.map((book) =>
    documentsOf(book, read).map((found) => pagesOf(book, found)),
  );
  const pages = documents.flat(2);
  const byRoute = new Map(pages.map((page) => [page.route, page]));
  const byFile = new Map(documents.flat().map((parts) => [parts[0]!.source.file, parts]));
  const navigation = documents.flatMap((each, at) => {
    const book = books[at]!;
    const documented = book.package && packageIn(resolve(book.package), read);
    const items = navigationOf(book, each);
    return documented ? items.map((item) => ({ ...item, package: documented })) : items;
  });

  /** The document's pages a link names, or nothing when it names no page of the site. */
  const named = (page: Page, path: string): Page[] | undefined => {
    if (!path) {
      return byFile.get(page.source.file);
    }
    const own = path === origin || path.startsWith(`${origin}/`);
    if (!own && !path.startsWith('/')) {
      return byFile.get(fileLinked(page.source.file, path)!);
    }
    const route = own ? path.slice(origin.length) || '/' : path;
    const target = byRoute.get(withoutTrailingSlash(route));
    return target && [target, ...byFile.get(target.source.file)!.filter((each) => each !== target)];
  };

  const lead = (page: Page, url: string): Lead => {
    const files = servedAt(served, origin, url);
    if (files) {
      return { link: files };
    }
    const [path, id] = split(url);
    if (SCHEME.test(path) && path !== origin && !path.startsWith(`${origin}/`)) {
      return { link: url };
    }
    const parts = named(page, path);
    if (!parts) {
      return { link: null, dead: 'no page' };
    }
    const first = parts[0]!;
    if (!id) {
      return { link: first.route };
    }
    const holder = parts.find((part) => part.anchors.some((each) => each.id === id));
    if (holder === page) {
      return { link: `#${id}` };
    }
    if (!holder) {
      return { link: `${parts.includes(page) ? '' : first.route}#${id}`, dead: 'no heading' };
    }
    return { link: holder.heading?.id === id ? holder.route : `${holder.route}#${id}` };
  };

  const dead = pages.flatMap((page) =>
    page.nodes
      .flatMap((node) => linksOf(node))
      .flatMap(({ url }) => {
        const { dead: reason } = lead(page, url);
        return reason ? [{ route: page.route, url, reason }] : [];
      }),
  );

  return {
    title: pages[0]?.title ?? '',
    pages,
    navigation,
    served,
    resolve: (page, url) => lead(page, url).link,
    dead,
  };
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
