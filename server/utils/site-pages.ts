/** What the site serves of its pages: the map every page shows, search, and a page to read. */

import { withoutTrailingSlash } from 'ufo';
import type { PageReading, SearchFile, SiteMap, TocLink } from '../../shared/docs.ts';
import { lifted, render, textOf } from './markdown.ts';
import { inOrder } from './site.ts';
import type { Page, Site } from './site.ts';

/** The headings under a page's own, nested by level, as its list of what it holds shows them. */
function tocOf(page: Page): TocLink[] {
  const top: TocLink[] = [];
  const open: TocLink[] = [];
  for (const { heading, id } of page.anchors.filter((each) => each !== page.heading)) {
    const link: TocLink = { id, text: textOf(heading), depth: lifted(heading.depth, page.lift) };
    while (open.length > 0 && open.at(-1)!.depth >= link.depth) {
      open.pop();
    }
    const parent = open.at(-1);
    if (parent) {
      (parent.children ??= []).push(link);
    } else {
      top.push(link);
    }
    open.push(link);
  }
  return top;
}

/** A page's parts as search finds them: the page, then each of its sections. */
function searchFilesOf(page: Page): SearchFile[] {
  const files: SearchFile[] = [
    { id: page.route, title: page.title, titles: [], level: 1, content: '' },
  ];
  const open: { depth: number; text: string }[] = [];
  let current = files[0]!;
  for (const node of page.nodes) {
    const own = page.anchors.find((each) => each.heading === node);
    if (!own || own === page.heading) {
      if (node.type !== 'heading') {
        current.content = `${current.content} ${textOf(node)}`.trim();
      }
      continue;
    }
    const depth = lifted(own.heading.depth, page.lift);
    while (open.length > 0 && open.at(-1)!.depth >= depth) {
      open.pop();
    }
    const text = textOf(own.heading);
    current = {
      id: `${page.route}#${own.id}`,
      title: text,
      titles: [page.title, ...open.map((each) => each.text)],
      level: depth,
      content: '',
    };
    files.push(current);
    open.push({ depth, text });
  }
  return files;
}

/**
 * What every page shows of the site, with the paths it serves that are no page, when it names any,
 * and the page that its releases follow, on a site that lists them.
 */
export const siteMap = (site: Site, releases?: string): SiteMap => ({
  title: site.title,
  navigation: site.navigation,
  ...(site.served.length === 0 ? {} : { served: site.served }),
  ...(releases === undefined ? {} : { releases }),
});

/** Every page and section of the site, as search finds them. */
export const searchFiles = (site: Site): SearchFile[] => site.pages.flatMap(searchFilesOf);

/** The page at `route`, or nothing when the site has none. */
export function pageReading(site: Site, route: string): PageReading | undefined {
  const path = withoutTrailingSlash(route);
  const page = site.pages.find((each) => each.route === path);
  if (!page) {
    return undefined;
  }
  const order = inOrder(site.navigation);
  const at = order.findIndex((each) => each.path === path);
  return {
    title: page.title,
    html: render(page.source.root, page.nodes, page.lift, (url) => site.resolve(page, url)),
    toc: tocOf(page),
    surround: [order[at - 1] ?? null, order[at + 1] ?? null],
  };
}

/** The anchors of every heading of the page at `route`, or none when the site has no such page. */
export const anchorsOf = (site: Site, route: string): string[] =>
  site.pages.find((page) => page.route === route)?.anchors.map((each) => each.id) ?? [];
