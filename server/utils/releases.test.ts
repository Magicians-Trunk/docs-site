import { describe, expect, it, vi } from 'vite-plus/test';
import { downloadOf, readReleases, releaseReadings } from './releases.ts';
import type { Fetch, GitHubRelease } from './releases.ts';

/** A published release of GrimSpec, as GitHub's API gives it, with `changes` over its fields. */
function release(changes: Partial<GitHubRelease> = {}): GitHubRelease {
  return {
    tag_name: 'grimspec-v0.2.0',
    name: 'GrimSpec 0.2.0',
    body: '## Fixed\n\n* Compile keeps [links](https://example.com) and [paths](notes.md).',
    draft: false,
    prerelease: false,
    published_at: '2026-12-05T23:30:00Z',
    html_url: 'https://github.com/owner/grimspec/releases/tag/grimspec-v0.2.0',
    assets: [],
    ...changes,
  };
}

const asset = (name: string) => ({ name, browser_download_url: `https://dl.test/${name}` });

describe('a release file', () => {
  it('is a download for the system and chip its name gives', () => {
    expect(downloadOf(asset('GrimSpec-0.2.0-arm64.dmg'))).toEqual({
      system: 'mac',
      chip: 'arm64',
      file: 'GrimSpec-0.2.0-arm64.dmg',
      url: 'https://dl.test/GrimSpec-0.2.0-arm64.dmg',
    });
    expect(downloadOf(asset('GrimSpec-0.2.0.dmg'))).toMatchObject({ system: 'mac', chip: 'x64' });
    expect(downloadOf(asset('GrimSpec Setup 0.2.0.exe'))).toMatchObject({
      system: 'windows',
      chip: 'x64',
    });
    expect(downloadOf(asset('GrimSpec-0.2.0-arm64.AppImage'))).toMatchObject({
      system: 'linux',
      chip: 'arm64',
    });
  });

  it('is no download when it is no installer', () => {
    expect(downloadOf(asset('GrimSpec-0.2.0-arm64.dmg.blockmap'))).toBeUndefined();
    expect(downloadOf(asset('latest-mac.yml'))).toBeUndefined();
  });
});

describe('the releases', () => {
  it('give each published release its date, notes, downloads and files', () => {
    const { releases } = releaseReadings([
      release({ assets: [asset('GrimSpec-0.2.0-arm64.dmg'), asset('latest-mac.yml')] }),
    ]);
    expect(releases).toEqual([
      {
        id: 'grimspec-v020',
        name: 'GrimSpec 0.2.0',
        published: '5 December 2026',
        prerelease: false,
        url: 'https://github.com/owner/grimspec/releases/tag/grimspec-v0.2.0',
        notes:
          '<h4 id="grimspec-v020-fixed"><a href="#grimspec-v020-fixed">Fixed</a></h4>\n' +
          '<ul>\n<li>Compile keeps <a href="https://example.com">links</a> and paths.</li>\n</ul>',
        downloads: [downloadOf(asset('GrimSpec-0.2.0-arm64.dmg'))],
        files: [
          { name: 'GrimSpec-0.2.0-arm64.dmg', url: 'https://dl.test/GrimSpec-0.2.0-arm64.dmg' },
          { name: 'latest-mac.yml', url: 'https://dl.test/latest-mac.yml' },
        ],
      },
    ]);
  });

  it('come newest published first, whatever order GitHub lists them in', () => {
    const { releases } = releaseReadings([
      release({ tag_name: 'v1', published_at: '2026-11-01T00:00:00Z' }),
      release({ tag_name: 'v3', published_at: '2026-12-01T00:00:00Z' }),
      release({ tag_name: 'v2', published_at: '2026-11-15T00:00:00Z' }),
    ]);
    expect(releases.map((each) => each.id)).toEqual(['v3', 'v2', 'v1']);
  });

  it('leave out drafts, and name a release by its tag when it has no name', () => {
    const { releases } = releaseReadings([
      release({ draft: true, published_at: null }),
      release({ name: null, tag_name: 'v1', body: null, prerelease: true }),
    ]);
    expect(releases).toMatchObject([{ id: 'v1', name: 'v1', notes: '', prerelease: true }]);
  });

  it('take no anchor that the page or another release already has', () => {
    const { releases, anchors } = releaseReadings(
      [
        release({ tag_name: 'v1-fixed', body: null, published_at: '2026-12-02T00:00:00Z' }),
        release({ tag_name: 'v1', body: '## Fixed', published_at: '2026-12-01T00:00:00Z' }),
        release({ tag_name: 'systems', body: null }),
        release({ tag_name: '🎉', body: '## X' }),
      ],
      ['download-grimspec', 'download', 'systems'],
    );
    expect(anchors).toEqual({ download: 'download-1', changes: 'what-changed' });
    expect(releases.map((each) => each.id)).toEqual(['systems-1', 'release', 'v1-fixed', 'v1']);
    expect(releases[3]!.notes).toContain('id="v1-fixed-1"');
    expect(releases[1]!.notes).toContain('id="release-x"');
  });

  it('put the shallowest heading of a release’s notes at h4, and none below h6', () => {
    const [shallow, deep] = releaseReadings([
      release({ body: '#### Deep\n\n##### Deeper', published_at: '2026-12-02T00:00:00Z' }),
      release({ tag_name: 'v1', body: '# Top\n\n###### Bottom' }),
    ]).releases;
    expect(deep!.notes).toContain('<h4 id="grimspec-v020-deep">');
    expect(deep!.notes).toContain('<h5 id="grimspec-v020-deeper">');
    expect(shallow!.notes).toContain('<h4 id="v1-top">');
    expect(shallow!.notes).toContain('<h6 id="v1-bottom">');
  });

  it('keep a picture in the notes only when its address has a scheme', () => {
    const [notes] = releaseReadings([
      release({
        body: '![The editor](shot.png) ![Logo](https://dl.test/logo.png)\n\n> ![Quote](q.png)',
      }),
    ]).releases;
    expect(notes!.notes).toBe(
      '<p>The editor <img src="https://dl.test/logo.png" alt="Logo"></p>\n' +
        '<blockquote>\n<p>Quote</p>\n</blockquote>',
    );
  });
});

/** A fetch that answers with each of `responses` in turn, and records what it was asked for. */
function answering(...responses: Response[]) {
  const asked: [string, RequestInit][] = [];
  const get: Fetch = (url, init) => {
    asked.push([url, init]);
    return Promise.resolve(responses[asked.length - 1]!);
  };
  return { asked, get };
}

/** A fetch that never reaches GitHub, as when the network is down. */
const unreachable: Fetch = () => Promise.reject(new TypeError('fetch failed'));

const CONFIG = { repository: 'owner/grimspec', page: '/download' };
const FIRST = 'https://api.github.com/repos/owner/grimspec/releases?per_page=100';
const HEADERS = { headers: { accept: 'application/vnd.github+json' } };

describe('reading the releases from GitHub', () => {
  it('reads every page of the repository’s releases, with the cask', async () => {
    const second = `${FIRST}&page=2`;
    const { asked, get } = answering(
      Response.json([release()], { headers: { link: `<${second}>; rel="next", <x>; rel="last"` } }),
      Response.json([
        release({ tag_name: 'v1', name: 'Old', published_at: '2026-01-01T00:00:00Z' }),
      ]),
    );
    const reading = await readReleases({ ...CONFIG, cask: 'grimspec' }, { get });
    expect(asked).toEqual([
      [FIRST, HEADERS],
      [second, HEADERS],
    ]);
    expect(reading.cask).toBe('grimspec');
    expect(reading.releases.map((each) => each.name)).toEqual(['GrimSpec 0.2.0', 'Old']);
  });

  it('gives no cask when the site names none, and keeps clear of the page’s anchors', async () => {
    const { get } = answering(Response.json([]));
    expect(await readReleases(CONFIG, { get, taken: ['download'] })).toEqual({
      releases: [],
      anchors: { download: 'download-1', changes: 'what-changed' },
    });
  });

  it('fails, and says why, when GitHub does not list them', async () => {
    const { get } = answering(new Response(null, { status: 404, statusText: 'Not Found' }));
    await expect(readReleases({ ...CONFIG, repository: 'owner/gone' }, { get })).rejects.toThrow(
      'GitHub did not list the releases of owner/gone: 404 Not Found. Check that releases.repository in the site’s runtimeConfig.docs names a public repository.',
    );
  });

  it('has no release, and asks GitHub nothing, where the app names no repository', async () => {
    const get = vi.fn<Fetch>();
    expect(await readReleases({ page: '/download' }, { get })).toMatchObject({ releases: [] });
    expect(get).not.toHaveBeenCalled();
  });

  it('fails, and names the repository, when GitHub answers with no list', async () => {
    const { get } = answering(Response.json({ message: 'Moved' }));
    await expect(readReleases(CONFIG, { get })).rejects.toThrow(
      'GitHub did not list the releases of owner/grimspec: its answer is no list.',
    );
  });

  it('fails, and names the repository, when GitHub cannot be reached', async () => {
    await expect(readReleases(CONFIG, { get: unreachable })).rejects.toThrow(
      'GitHub did not list the releases of owner/grimspec: TypeError: fetch failed.',
    );
  });
});
