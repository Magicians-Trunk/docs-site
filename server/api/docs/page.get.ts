import { createError, defineEventHandler, getQuery } from 'h3';
import { useRuntimeConfig } from 'nitropack/runtime';
import { siteNow } from '../../utils/read.ts';
import { pageReading } from '../../utils/site-pages.ts';

/** The page `?path=` names, read from its document each time, so an edit shows at once. */
function docsPage(event: Parameters<typeof getQuery>[0]) {
  const path = getQuery(event).path;
  const site = siteNow(useRuntimeConfig(event).docs);
  const reading = typeof path === 'string' ? pageReading(site, path) : undefined;
  if (!reading) {
    throw createError({ statusCode: 404, statusMessage: 'Page not found' });
  }
  return reading;
}

export default defineEventHandler(docsPage);
