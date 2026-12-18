import { defineEventHandler } from 'h3';
import { useRuntimeConfig } from 'nitropack/runtime';
import { siteNow } from '../../utils/read.ts';
import { searchFiles } from '../../utils/site-pages.ts';

/**
 * Every page and section of the site, as search finds them, read from its documents each time.
 * `nuxt generate` writes it once, as one file that search loads when a reader first opens it.
 */
export default defineEventHandler((event) => searchFiles(siteNow(useRuntimeConfig(event).docs)));
