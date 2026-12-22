import { readFileSync } from 'node:fs';
import type { DocsConfig } from '../../shared/docs.ts';
import { buildSite } from './site.ts';
import type { Site } from './site.ts';

/** Whether `error` says that no file is there, also where a part of its path is a file. */
const isAbsent = (error: unknown) =>
  error instanceof Error &&
  'code' in error &&
  (error.code === 'ENOENT' || error.code === 'ENOTDIR');

/**
 * A document's text from the disk, or nothing when there is no such file. Any other error stops the
 * read and names the file, such as too many open files. A page left out for one would show as a page that the site
 * does not have.
 */
export function readDocument(file: string): string | undefined {
  try {
    return readFileSync(file, 'utf8');
  } catch (error) {
    if (isAbsent(error)) {
      return undefined;
    }
    throw new Error(`The site can't read ${file}: ${String(error)}`, { cause: error });
  }
}

/** The site as its documents are now, read where the compile wrote them, never copied. */
export const siteNow = (config: DocsConfig): Site => buildSite(config, readDocument);
