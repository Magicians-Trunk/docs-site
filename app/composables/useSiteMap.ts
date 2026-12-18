import { useFetch } from '#imports';
import type { SiteMap } from '../../shared/docs.ts';

/** The site's name and navigation, fetched once and shared by every page. */
export const useSiteMap = () => useFetch<SiteMap>('/api/docs/site', { key: 'docs-site' });
