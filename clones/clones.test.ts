import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vite-plus/test';
import {
  attestationsOf,
  clonesFolder,
  cloneRelease,
  fetchAttestations,
  installedFolder,
  isFromNpm,
  provenanceCommit,
  referenceFolder,
  releaseTag,
  repositoryOf,
  shortName,
  writeClones,
} from './clones.ts';
import type { CloneSources } from './clones.ts';

const COMMIT = 'ee8ca6fcb524ce3511285983f9a6ca032ca69e28';

/** npm's attestations of a version whose provenance names `uri` and `commit`. */
const attestations = (uri: string, commit = COMMIT, path = '.github/workflows/release.yml') => ({
  attestations: [
    {
      predicateType: 'https://github.com/npm/attestation/tree/main/specs/publish/v0.1',
      bundle: { dsseEnvelope: { payload: '' } },
    },
    {
      predicateType: 'https://slsa.dev/provenance/v1',
      bundle: {
        dsseEnvelope: {
          payload: Buffer.from(
            JSON.stringify({
              predicate: {
                buildDefinition: {
                  externalParameters: { workflow: { path } },
                  resolvedDependencies: [{ uri, digest: { gitCommit: commit } }],
                },
              },
            }),
          ).toString('base64'),
        },
      },
    },
  ],
});

/** The provenance of the release of the package `name` at `version`, as npm gives it. */
const released = (name: string, version: string, commit = COMMIT) =>
  attestations(
    `git+https://github.com/Magicians-Trunk/${shortName(name)}@refs/tags/${shortName(name)}-v${version}`,
    commit,
  );

/** This package's folder, which stands in for a site: it installs config and ui. */
const SITE = resolve(import.meta.dirname, '..');

/** The version of the package `name` that the site installs. */
const installedVersion = (name: string): string =>
  JSON.parse(readFileSync(join(installedFolder(SITE, name), 'package.json'), 'utf8')).version;

/** Sources that answer as npm and git would for releases at `commit`, and record each call. */
function sources(cloned = COMMIT) {
  const calls: string[] = [];
  const said: string[] = [];
  const fake: CloneSources = {
    attestations: (name, version) => {
      calls.push(`attestations of ${name} ${version}`);
      return Promise.resolve(released(name, version));
    },
    run: (command, args, cwd) => {
      calls.push(`${cwd}: ${command} ${args.join(' ')}`);
      return Promise.resolve(args[0] === 'rev-parse' ? `${cloned}\n` : '');
    },
    remove: (folder) => {
      calls.push(`remove ${folder}`);
      return Promise.resolve();
    },
    say: (line) => void said.push(line),
  };
  return { fake, calls, said };
}

afterEach(() => {
  vi.unstubAllGlobals();
});

/** Reads the attestations of config 0.1.0. */
const read = () => fetchAttestations('@magicians/config', '0.1.0');

describe('the attestations of a release', () => {
  const url = attestationsOf('@magicians/config', '0.1.0');

  it('are the JSON at their URL', async () => {
    const fetched = vi.fn<typeof fetch>(() => Promise.resolve(Response.json({ attestations: [] })));
    vi.stubGlobal('fetch', fetched);
    await expect(read()).resolves.toEqual({ attestations: [] });
    expect(fetched).toHaveBeenCalledExactlyOnceWith(url);
  });

  it('stop on a version that npm has no such release of, and say to release it first', async () => {
    vi.stubGlobal('fetch', () => Promise.resolve(Response.json({}, { status: 404 })));
    await expect(read()).rejects.toThrow(
      new Error(
        `npm has no release of @magicians/config 0.1.0 with provenance. Release it first, then run the build again. ${url} answered 404`,
      ),
    );
  });

  it('stop on any other answer that is an error, and say to run the build again', async () => {
    vi.stubGlobal('fetch', () => Promise.resolve(Response.json({}, { status: 503 })));
    await expect(read()).rejects.toThrow(
      new Error(
        `npm gave no provenance of @magicians/config 0.1.0. Run the build again. ${url} answered 503`,
      ),
    );
  });

  it('stop when npm does not answer, or its answer breaks off, and keep the cause', async () => {
    const down = new TypeError('fetch failed');
    vi.stubGlobal('fetch', () => Promise.reject(down));
    const stopped = `npm gave no provenance of @magicians/config 0.1.0. Run the build again. ${url} failed`;
    await expect(read()).rejects.toThrow(new Error(stopped, { cause: down }));
    vi.stubGlobal('fetch', () => Promise.resolve(new Response('{"attest')));
    await expect(read()).rejects.toThrow(stopped);
  });
});

describe('the clones of the packages that a site installs', () => {
  it('name the tag, the repository and the attestations of a release', () => {
    expect(releaseTag('@magicians/config', '0.1.0')).toBe('config-v0.1.0');
    expect(repositoryOf('@magicians/config')).toBe('https://github.com/Magicians-Trunk/config');
    expect(attestationsOf('@magicians/config', '0.1.0')).toBe(
      'https://registry.npmjs.org/-/npm/v1/attestations/@magicians%2fconfig@0.1.0',
    );
    expect(clonesFolder('/site')).toBe('/site/clones');
  });

  it('name those of a package with no scope', () => {
    expect(releaseTag('scriv-tools', '0.1.0')).toBe('scriv-tools-v0.1.0');
    expect(repositoryOf('scriv-tools')).toBe('https://github.com/Magicians-Trunk/scriv-tools');
    expect(attestationsOf('scriv-tools', '0.1.0')).toBe(
      'https://registry.npmjs.org/-/npm/v1/attestations/scriv-tools@0.1.0',
    );
  });

  it("take the commit that npm's provenance names for the release's tag", () => {
    expect(
      provenanceCommit('@magicians/config', '0.1.0', released('@magicians/config', '0.1.0')),
    ).toBe(COMMIT);
  });

  it('stop on a release with no provenance, or one that names another tag, repository or source', () => {
    expect(() => provenanceCommit('@magicians/config', '0.1.0', {})).toThrow(
      'npm has no provenance of @magicians/config 0.1.0',
    );
    expect(() =>
      provenanceCommit('@magicians/config', '0.1.0', released('@magicians/config', '0.0.9')),
    ).toThrow(
      "npm's provenance of @magicians/config 0.1.0 names git+https://github.com/Magicians-Trunk/config@refs/tags/config-v0.0.9, not git+https://github.com/Magicians-Trunk/config@refs/tags/config-v0.1.0",
    );
    expect(() =>
      provenanceCommit(
        '@magicians/config',
        '0.1.0',
        attestations('git+https://github.com/Someone/config@refs/tags/config-v0.1.0'),
      ),
    ).toThrow(
      'names git+https://github.com/Someone/config@refs/tags/config-v0.1.0, not git+https://github.com/Magicians-Trunk/config@',
    );
    const none = { ...released('@magicians/config', '0.1.0') };
    const [, slsa] = none.attestations;
    slsa!.bundle.dsseEnvelope.payload = Buffer.from(
      JSON.stringify({
        predicate: {
          buildDefinition: {
            externalParameters: { workflow: { path: '.github/workflows/release.yml' } },
            resolvedDependencies: [],
          },
        },
      }),
    ).toString('base64');
    expect(() => provenanceCommit('@magicians/config', '0.1.0', none)).toThrow(
      'names undefined, not',
    );
  });

  it('stop on a release that another workflow than release.yml built', () => {
    const uri = 'git+https://github.com/Magicians-Trunk/config@refs/tags/config-v0.1.0';
    expect(() =>
      provenanceCommit(
        '@magicians/config',
        '0.1.0',
        attestations(uri, COMMIT, '.github/workflows/ci.yml'),
      ),
    ).toThrow(
      "npm's provenance of @magicians/config 0.1.0 names the workflow .github/workflows/ci.yml, not .github/workflows/release.yml",
    );
  });

  it('refuse a build of a package that they do not clone, before they remove anything', async () => {
    const { fake, calls } = sources();
    await expect(
      writeClones(SITE, ['@magicians/config'], ['@magicians/ui', 'ui', '@magicians/config'], fake),
    ).rejects.toThrow(
      '--build names a package that is not among the packages to clone: @magicians/ui, ui. The packages are: @magicians/config',
    );
    expect(calls).toEqual([]);
  });

  it('clone a release at its tag, check the commit, then install it and write its reference', async () => {
    const { fake, calls, said } = sources();
    await cloneRelease('@magicians/config', '0.1.0', '/site/clones/config', false, fake);
    expect(calls).toEqual([
      'attestations of @magicians/config 0.1.0',
      '.: git clone --depth 1 --branch config-v0.1.0 https://github.com/Magicians-Trunk/config /site/clones/config',
      '/site/clones/config: git rev-parse HEAD',
      '/site/clones/config: vp install --frozen-lockfile',
      '/site/clones/config: vp run docs:reference --treatValidationWarningsAsErrors false',
    ]);
    expect(said).toEqual([
      `config: cloned config-v0.1.0 at ${COMMIT}, the commit that npm's provenance names.`,
    ]);
  });

  it('build a release whose site serves its playground too', async () => {
    const { fake, calls } = sources();
    await cloneRelease('@magicians/ui', '0.2.0', '/site/clones/ui', true, fake);
    expect(calls.at(-1)).toBe('/site/clones/ui: vp run build');
  });

  it("stop before the install when the tag is not at the commit that npm's provenance names", async () => {
    const { fake, calls } = sources('0'.repeat(40));
    await expect(
      cloneRelease('@magicians/config', '0.1.0', '/site/clones/config', false, fake),
    ).rejects.toThrow(
      `The tag config-v0.1.0 is at ${'0'.repeat(40)}, but npm's provenance of @magicians/config 0.1.0 names ${COMMIT}`,
    );
    expect(calls.at(-1)).toBe('/site/clones/config: git rev-parse HEAD');
  });

  it('clone each package at the version that the site installs, after the clones of an earlier build go, and build ui', async () => {
    const { fake, calls } = sources();
    await writeClones(SITE, ['@magicians/config', '@magicians/ui'], ['@magicians/ui'], fake);
    expect(calls[0]).toBe(`remove ${SITE}/clones`);
    expect(calls.filter((call) => call.includes('git clone'))).toEqual([
      `.: git clone --depth 1 --branch config-v${installedVersion('@magicians/config')} https://github.com/Magicians-Trunk/config ${SITE}/clones/config`,
      `.: git clone --depth 1 --branch ui-v${installedVersion('@magicians/ui')} https://github.com/Magicians-Trunk/ui ${SITE}/clones/ui`,
    ]);
    expect(calls.filter((call) => call.endsWith('vp run build'))).toEqual([
      `${SITE}/clones/ui: vp run build`,
    ]);
  });

  it('tell a package from npm by the folder where the site installs it', () => {
    expect(isFromNpm('/site/node_modules/.pnpm/x/node_modules/@magicians/ui')).toBe(true);
    expect(isFromNpm('/trunk/packages/@magicians/ui')).toBe(false);
  });

  it('name the site that does not install a package', () => {
    expect(() => installedFolder(SITE, 'scriv-tools-missing')).toThrow(
      `The site in ${SITE} does not install scriv-tools-missing`,
    );
    expect(() => installedFolder(SITE, 'node:fs')).toThrow('does not install node:fs');
  });

  it('hold the reference of a package from npm, which a package of the workspace holds itself', () => {
    const fromNpm = '/site/node_modules/.pnpm/@magicians+ui@0.2.0/node_modules/@magicians/ui';
    expect(referenceFolder('/site', '@magicians/ui', '/trunk/packages/@magicians/ui')).toBe(
      '/trunk/packages/@magicians/ui/docs/reference',
    );
    expect(referenceFolder('/site', '@magicians/ui', fromNpm)).toBe(
      '/site/clones/ui/docs/reference',
    );
  });
});
