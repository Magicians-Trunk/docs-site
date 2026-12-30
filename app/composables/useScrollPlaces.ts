import { useState } from '#imports';

/**
 * How far down the reader is on each open page, in pixels, by the page's path. A page drops out of
 * the document while another tab shows, and the browser then forgets its scroll.
 */
export const useScrollPlaces = () =>
  useState<Record<string, number>>('docs-scroll-places', () => ({}));
