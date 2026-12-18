import { createError, defineEventHandler } from 'h3';
import { useRuntimeConfig } from 'nitropack/runtime';
import type { DocsConfig } from '../../../shared/docs.ts';
import { siteNow } from '../../utils/read.ts';
import { readReleases } from '../../utils/releases.ts';
import { anchorsOf } from '../../utils/site-pages.ts';

/**
 * The releases of the site's app, read from GitHub each time. `nuxt generate` saves them with the
 * releases page, so a static host serves them as they were when it built the site.
 */
async function siteReleases(event: Parameters<typeof useRuntimeConfig>[0]) {
  const docs: DocsConfig = useRuntimeConfig(event).docs;
  if (!docs.releases) {
    throw createError({ statusCode: 404, statusMessage: 'The site lists no releases' });
  }
  return readReleases(docs.releases, { taken: anchorsOf(siteNow(docs), docs.releases.page) });
}

export default defineEventHandler(siteReleases);
