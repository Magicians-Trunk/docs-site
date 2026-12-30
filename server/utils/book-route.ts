import { join, posix, relative, sep } from 'node:path';
import { withoutTrailingSlash } from 'ufo';
import type { Book } from '../../shared/docs.ts';

/** Whether `file` is `folder` or under it. */
export const within = (folder: string, file: string) => !relative(folder, file).startsWith('..');

/** A book, with the path its pages are under. */
export interface Placed extends Book {
  route: string;
}

/**
 * A document's path on the site: its path in the book, where a README stands for its folder, and the
 * front file for the book. The path leaves out the folder that the book names for that.
 */
export function routeOf(book: Placed, file: string): string {
  if (book.front !== undefined && file === join(book.root, book.front)) {
    return withoutTrailingSlash(posix.join('/', book.route));
  }
  const left = join(book.root, book.leaveOut ?? '');
  const from = within(left, file) ? left : book.root;
  const path = relative(from, file).split(sep).join('/').replace(/\.md$/, '');
  return withoutTrailingSlash(posix.join('/', book.route, path.replace(/(^|\/)README$/, '')));
}
