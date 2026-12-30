import { defineEventHandler, setResponseHeader } from 'h3';
import { useRuntimeConfig } from 'nitropack/runtime';
import { siteNow } from '../utils/read.ts';
import { sitemap } from '../utils/site-pages.ts';

/** The site's pages for search engines, which `nuxt generate` writes once. */
function pagesForEngines(event: Parameters<typeof setResponseHeader>[0]) {
  setResponseHeader(event, 'content-type', 'application/xml; charset=utf-8');
  return sitemap(siteNow(useRuntimeConfig(event).docs));
}

export default defineEventHandler(pagesForEngines);
