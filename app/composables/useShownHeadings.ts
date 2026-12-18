import { useState } from '#imports';
import type { TocLink } from '../../shared/docs.ts';

/**
 * The headings of the page that shows, which the page gives the frame for On this page. The frame
 * lists them after the page, so the page gives them first, on the server too. Only the headings
 * travel twice, not the page's HTML.
 */
export const useShownHeadings = () => useState<TocLink[]>('docs-shown-headings', () => []);
