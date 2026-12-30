import { basename, join, posix, relative } from 'node:path';
import type { Book } from '../../shared/docs.ts';
import { routeOf } from './book-route.ts';
import type { Placed } from './book-route.ts';
import { textOf } from './markdown.ts';
import type { Anchor } from './markdown.ts';
import type { Found, Page } from './site.ts';

/** The heading level a document splits into pages at: the shallowest it uses more than once. */
function splitLevel(anchors: Anchor[]): number {
  const counts = new Map<number, number>();
  for (const { heading } of anchors) {
    counts.set(heading.depth, (counts.get(heading.depth) ?? 0) + 1);
  }
  const repeated = [...counts].filter(([, count]) => count > 1).map(([depth]) => depth);
  return repeated.length > 0 ? Math.min(...repeated) : 0;
}

/** Whether the book splits the document at `file` into pages. */
const splits = ({ root, split: files }: Book, file: string): boolean =>
  Array.isArray(files) ? files.some((each) => join(root, each) === file) : files;

/**
 * A document's pages. Whole, its title is its top heading, or, with none, the title its table
 * of contents lists it by, as the compile names a page. Split, each heading at its split level
 * starts a page, which holds what follows up to the next. The first page also holds what comes
 * before its heading, and has the document's own path. Each other page has its heading's anchor
 * after that path. Where the book names the document in `whole`, one more page holds all of it.
 */
export function pagesOf(book: Placed, { source, listed }: Found): Page[] {
  const route = routeOf(book, source.file);
  const { root, anchors } = source;
  if (!splits(book, source.file) || anchors.length === 0) {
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
  const parts = starts.map((start, at): Page => {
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
  const whole = book.whole?.[relative(book.root, source.file)];
  return whole
    ? [
        ...parts,
        {
          route: posix.join('/', book.route, whole.path),
          title: whole.title,
          source,
          nodes: root.children,
          heading: anchors[0],
          anchors,
          lift: 0,
          wholeOf: route,
        },
      ]
    : parts;
}
