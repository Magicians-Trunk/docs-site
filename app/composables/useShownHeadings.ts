import { useState } from '#imports';
import type { TocLink } from '../../shared/docs.ts';

/**
 * The headings of the page that shows, for On this page. The frame loads those of the first page, and
 * each page that opens after it gives its own. Only the headings
 * travel twice, not the page's HTML.
 */
export const useShownHeadings = () => useState<TocLink[]>('docs-shown-headings', () => []);
