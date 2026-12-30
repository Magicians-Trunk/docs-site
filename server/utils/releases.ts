/** The releases of a site's app, read from its repository's GitHub Releases. */

import type {
  Download,
  ReleaseReading,
  ReleasesConfig,
  ReleasesReading,
} from '../../shared/docs.ts';
import type { Nodes } from 'mdast';
import { anchor, parse, render, slugger } from './markdown.ts';

/** The level a release's shallowest note heading takes: h4. */
const notesHeadingLevel = 4;

/** A file of a release, as GitHub's API gives it. */
export interface GitHubAsset {
  name: string;
  browser_download_url: string;
}

/** A release, as GitHub's API gives it. */
export interface GitHubRelease {
  tag_name: string;
  name: string | null;
  body: string | null;
  draft: boolean;
  prerelease: boolean;
  published_at: string | null;
  html_url: string;
  assets: GitHubAsset[];
}

/** A release that GitHub published, which has a page for a reader. */
type Published = GitHubRelease & { published_at: string };

/** Fetches a URL, as the global `fetch` does. */
export type Fetch = (url: string, init: RequestInit) => Promise<Response>;

/**
 * The installer of each system, by the end of its file's name, as electron-builder names them: a
 * Mac disk image, a Windows installer and a Linux AppImage. Any other file, such as an update's
 * blockmap, is no download.
 */
const SYSTEMS: [string, Download['system']][] = [
  ['.dmg', 'mac'],
  ['.exe', 'windows'],
  ['.AppImage', 'linux'],
];

/**
 * What a reader downloads from `asset`, or nothing when it is no installer. electron-builder puts
 * the chip in a package's name, except for x64.
 */
export function downloadOf(asset: GitHubAsset): Download | undefined {
  const found = SYSTEMS.find(([end]) => asset.name.endsWith(end));
  if (!found) {
    return undefined;
  }
  const chip = /[-_.]arm64[-_.]/.test(asset.name) ? 'arm64' : 'x64';
  return { system: found[1], chip, file: asset.name, url: asset.browser_download_url };
}

/** An address with a scheme. A relative one would point into the site, which has no such file. */
const SCHEME = /^[a-z][a-z\d+.-]*:/i;

/** A link in a release's notes keeps its address when it has a scheme, and is its text otherwise. */
const external = (url: string) => (SCHEME.test(url) ? url : null);

/** Swaps each picture under `node` that has no scheme in its address for its alt text. */
function dropRelativeImages(node: Nodes): void {
  if (!('children' in node)) {
    return;
  }
  for (const [at, child] of node.children.entries()) {
    if (child.type === 'image' && !SCHEME.test(child.url)) {
      // join() reads a missing alt as no text.
      node.children[at] = { type: 'text', value: [child.alt].join('') };
    } else {
      dropRelativeImages(child);
    }
  }
}

/**
 * A release's notes as HTML, under the release's own heading. Their shallowest heading is h4, and
 * none is deeper than h6. Each heading's anchor starts with the release's, and `slug` keeps it
 * apart from every other anchor of the page.
 */
function notesOf(body: string, id: string, slug: (text: string) => string): string {
  const root = parse(body);
  dropRelativeImages(root);
  const anchors = anchor(root);
  for (const each of anchors) {
    each.heading.data = { hProperties: { id: slug(`${id}-${each.id}`) } };
  }
  const shallowest = Math.min(...anchors.map((each) => each.heading.depth));
  return render(
    root,
    root.children,
    anchors.length > 0 ? shallowest - notesHeadingLevel : 0,
    external,
  );
}

/** The day a release was published, as a reader reads a date, the same in every time zone. */
const DAY = new Intl.DateTimeFormat('en-GB', { dateStyle: 'long', timeZone: 'UTC' });

/** Whether a reader has a page for `release` on GitHub: a draft has none. */
const published = (release: GitHubRelease): release is Published =>
  !release.draft && release.published_at !== null;

/** Newest published first. */
const newestFirst = (a: Published, b: Published) => b.published_at.localeCompare(a.published_at);

/**
 * Each published release, newest first, as the site lists it, and the anchors of the headings that
 * the releases start with. Every anchor is new to the page, whose own anchors are `taken`.
 */
export function releaseReadings(
  releases: GitHubRelease[],
  taken: string[] = [],
): Pick<ReleasesReading, 'releases' | 'anchors'> {
  const slug = slugger();
  for (const id of taken) {
    slug(id);
  }
  const anchors = { download: slug('download'), changes: slug('what-changed') };
  const readings = releases
    .filter(published)
    .toSorted(newestFirst)
    .map((release): ReleaseReading => {
      const id = slug(slugger()(release.tag_name) || 'release');
      return {
        id,
        name: release.name || release.tag_name,
        published: DAY.format(new Date(release.published_at)),
        prerelease: release.prerelease,
        url: release.html_url,
        notes: notesOf(release.body ?? '', id, slug),
        downloads: release.assets.flatMap((asset) => downloadOf(asset) ?? []),
        files: release.assets.map(({ name, browser_download_url }) => ({
          name,
          url: browser_download_url,
        })),
      };
    });
  return { releases: readings, anchors };
}

/** The address of the next page of a list, from GitHub's Link header, or nothing on the last. */
const nextPage = (response: Response) =>
  /<([^>]+)>;\s*rel="next"/.exec(response.headers.get('link') ?? '')?.[1];

/**
 * Every release of `repository`, from GitHub's API, page by page. It throws when GitHub does not
 * answer with the releases, so a site never shows an empty list in their place.
 */
async function listedOn(repository: string, get: Fetch): Promise<GitHubRelease[]> {
  const failed = (why: string) =>
    new Error(
      `GitHub did not list the releases of ${repository}: ${why}. ` +
        'Check that releases.repository in the site’s runtimeConfig.docs names a public repository.',
    );
  const listed: GitHubRelease[] = [];
  let url: string | undefined = `https://api.github.com/repos/${repository}/releases?per_page=100`;
  while (url !== undefined) {
    const response = await get(url, { headers: { accept: 'application/vnd.github+json' } }).catch(
      (error: unknown) => {
        throw failed(String(error));
      },
    );
    if (!response.ok) {
      throw failed(`${response.status} ${response.statusText}`);
    }
    const page: unknown = await response.json();
    if (!Array.isArray(page)) {
      throw failed('its answer is no list');
    }
    const releases: GitHubRelease[] = page;
    listed.push(...releases);
    url = nextPage(response);
  }
  return listed;
}

/**
 * The releases of the repository that `config` names, with the cask, or none where it names no
 * repository. Their anchors are new to the page whose anchors are `taken`.
 */
export async function readReleases(
  config: ReleasesConfig,
  { taken = [], get = fetch }: { taken?: string[]; get?: Fetch } = {},
): Promise<ReleasesReading> {
  const listed = config.repository === undefined ? [] : await listedOn(config.repository, get);
  const reading = releaseReadings(listed, taken);
  return config.cask ? { ...reading, cask: config.cask } : reading;
}
