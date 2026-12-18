import { readFileSync } from 'node:fs';
import type { DocsConfig } from '../../shared/docs.ts';
import { buildSite } from './site.ts';
import type { Site } from './site.ts';

/** A document's text from the disk, or nothing when there is no such file. */
export function readDocument(file: string): string | undefined {
  try {
    return readFileSync(file, 'utf8');
  } catch {
    return undefined;
  }
}

/** The site as its documents are now, read where the compile wrote them, never copied. */
export const siteNow = (config: DocsConfig): Site => buildSite(config, readDocument);
