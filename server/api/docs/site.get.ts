import { defineEventHandler } from 'h3';
import { useRuntimeConfig } from 'nitropack/runtime';
import type { DocsConfig } from '../../../shared/docs.ts';
import { siteNow } from '../../utils/read.ts';
import { siteMap } from '../../utils/site-pages.ts';

/** The site's name and navigation, read from its documents each time. */
function site(event: Parameters<typeof useRuntimeConfig>[0]) {
  const docs: DocsConfig = useRuntimeConfig(event).docs;
  return siteMap(siteNow(docs), docs.releases?.page);
}

export default defineEventHandler(site);
