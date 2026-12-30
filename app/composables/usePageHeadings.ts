import { useFetch } from '#imports';
import type { PageReading, ReleasesReading, SiteMap, TocLink } from '../../shared/docs.ts';

/** The page at `path`, fetched once for the frame and the page alike. */
export const usePage = (path: string) =>
  useFetch<PageReading>('/api/docs/page', { query: { path }, key: `docs-page-${path}` });

/** The releases of the site's app, fetched once for the frame and their page alike. */
export const useReleases = () =>
  useFetch<ReleasesReading>('/api/docs/releases', { key: 'docs-releases' });

/** The release to download: the latest that is no pre-release, or the latest of all. */
export const latestOf = ({ releases }: ReleasesReading) =>
  releases.find((each) => !each.prerelease) ?? releases[0];

/** The headings of the releases, as On this page lists them, or none with no release. */
export function releaseHeadings(reading: ReleasesReading): TocLink[] {
  const { releases, anchors } = reading;
  return latestOf(reading)
    ? [
        { id: anchors.download, text: 'Download', depth: 2 },
        {
          id: anchors.changes,
          text: 'What changed',
          depth: 2,
          children: releases.map((each) => ({ id: each.id, text: each.name, depth: 3 })),
        },
      ]
    : [];
}

/**
 * The headings of the page at `path`, with those of the releases on the page that has them. The frame
 * waits for them before it draws, since the server draws On this page before the page itself. A page
 * that fails to load has none here, and says why itself.
 */
export async function usePageHeadings(path: string, site: SiteMap): Promise<TocLink[]> {
  const [page, releases] = await Promise.all([
    usePage(path),
    site.releases === path ? useReleases() : undefined,
  ]);
  const released = releases?.data.value;
  return [...(page.data.value?.toc ?? []), ...(released ? releaseHeadings(released) : [])];
}
