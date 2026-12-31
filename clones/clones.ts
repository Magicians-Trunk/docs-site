/**
 * The clones that a site's build makes, of the packages whose reference it shows. An npm package holds
 * no reference and no playground, so the build clones each package at the tag of the version that the
 * site installs, and writes them there.
 */
import { existsSync, readFileSync, realpathSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join, sep } from 'node:path';
import { z } from 'zod';

/**
 * The folder of the package `name` as the site in the folder `site` installs it: in the workspace of
 * both, the package itself, and elsewhere, the package from npm. It looks for the folder as Node does,
 * since some packages export no entry to resolve.
 */
export function installedFolder(site: string, name: string): string {
  const resolver = createRequire(join(site, 'package.json'));
  for (const modules of resolver.resolve.paths(name) ?? []) {
    const folder = join(modules, name);
    if (existsSync(join(folder, 'package.json'))) {
      return realpathSync(folder);
    }
  }
  throw new Error(`The site in ${site} does not install ${name}`);
}

/**
 * Whether `installed`, the folder of a package as a site installs it, comes from npm. In the workspace
 * of both, it is a folder outside any `node_modules`.
 */
export const isFromNpm = (installed: string): boolean =>
  installed.split(sep).includes('node_modules');

/** The folder of the site `site` that holds the clones. */
export const clonesFolder = (site: string) => join(site, 'clones');

/** The name of the package `name` without its scope, such as `config`: its repository's and its clone's. */
export const shortName = (name: string) => name.replace(/^@[^/]+\//, '');

/**
 * The folder of the reference of the package `name`, which the site in the folder `site` installs at
 * `installed`: in the workspace of both, where the package's `vp run docs:reference` writes it, and
 * for a package from npm, in its clone.
 */
export const referenceFolder = (site: string, name: string, installed: string) =>
  join(
    isFromNpm(installed) ? join(clonesFolder(site), shortName(name)) : installed,
    'docs/reference',
  );

/** The tag of the release of the package `name` at `version`, such as `config-v0.1.0`. */
export const releaseTag = (name: string, version: string) => `${shortName(name)}-v${version}`;

/** The public repository of the package `name`, as git clones it. */
export const repositoryOf = (name: string) =>
  `https://github.com/Magicians-Trunk/${shortName(name)}`;

/** The address of npm's attestations of the package `name` at `version`. */
export const attestationsOf = (name: string, version: string) =>
  `https://registry.npmjs.org/-/npm/v1/attestations/${name.replace('/', '%2f')}@${version}`;

/** The predicate type of npm's provenance, which names the commit that the release built. */
const PROVENANCE = 'https://slsa.dev/provenance/v1';

/** npm's attestations of a version, as far as its provenance goes. */
const Attestations = z.object({
  attestations: z
    .array(
      z.object({
        predicateType: z.string(),
        bundle: z.object({ dsseEnvelope: z.object({ payload: z.string() }) }),
      }),
    )
    .optional(),
});

/** The one workflow of a public repository that publishes to npm. */
const RELEASE_WORKFLOW = '.github/workflows/release.yml';

/** The provenance statement in an attestation's payload, as far as its workflow and its source go. */
const Statement = z.object({
  predicate: z.object({
    buildDefinition: z.object({
      externalParameters: z.object({ workflow: z.object({ path: z.string() }) }),
      resolvedDependencies: z.array(
        z.object({ uri: z.string(), digest: z.object({ gitCommit: z.string() }) }),
      ),
    }),
  }),
});

/** The status of an answer for what a server does not have. */
const NOT_FOUND = 404;

/** What the clones read and run. */
export type CloneSources = {
  /** npm's attestations of the package `name` at `version`. */
  attestations: (name: string, version: string) => Promise<unknown>;
  /** Runs `command` with `args` in the folder `cwd`, and gives what it printed. */
  run: (command: string, args: string[], cwd: string) => Promise<string>;
  /** Removes the folder `folder`, and all that it holds. */
  remove: (folder: string) => Promise<void>;
  /** Writes one line of what it says. */
  say: (line: string) => void;
};

/**
 * npm's attestations of the package `name` at `version`. npm answers 404 for a version that it does not
 * have, and for one that was published with no provenance. Any other failure can pass by itself.
 */
export async function fetchAttestations(name: string, version: string): Promise<unknown> {
  const url = attestationsOf(name, version);
  const again = `npm gave no provenance of ${name} ${version}. Run the build again. ${url}`;
  let answer: Response;
  try {
    answer = await fetch(url);
    if (answer.ok) {
      return await answer.json();
    }
  } catch (error) {
    throw new Error(`${again} failed`, { cause: error });
  }
  throw new Error(
    answer.status === NOT_FOUND
      ? `npm has no release of ${name} ${version} with provenance. Release it first, then run the build again. ${url} answered ${NOT_FOUND}`
      : `${again} answered ${answer.status}`,
  );
}

/**
 * The commit that npm's provenance names for the package `name` at `version`, from
 * `attestations`. The provenance must name the package's public repository, the tag of its release and
 * the workflow that publishes, so the commit is the one that the release built.
 */
export function provenanceCommit(name: string, version: string, attestations: unknown): string {
  const tag = releaseTag(name, version);
  const provenance = Attestations.parse(attestations).attestations?.find(
    ({ predicateType }) => predicateType === PROVENANCE,
  );
  if (provenance === undefined) {
    throw new Error(`npm has no provenance of ${name} ${version}`);
  }
  const statement = Statement.parse(
    JSON.parse(Buffer.from(provenance.bundle.dsseEnvelope.payload, 'base64').toString('utf8')),
  );
  const { externalParameters, resolvedDependencies } = statement.predicate.buildDefinition;
  const { path } = externalParameters.workflow;
  if (path !== RELEASE_WORKFLOW) {
    throw new Error(
      `npm's provenance of ${name} ${version} names the workflow ${path}, not ${RELEASE_WORKFLOW}`,
    );
  }
  const [source] = resolvedDependencies;
  const expected = `git+${repositoryOf(name)}@refs/tags/${tag}`;
  if (source?.uri !== expected) {
    throw new Error(`npm's provenance of ${name} ${version} names ${source?.uri}, not ${expected}`);
  }
  return source.digest.gitCommit;
}

/**
 * TypeDoc's option that lets it write a reference with warnings in it. A release never changes, so a
 * warning about one, such as a type that its reference leaves out, does not stop the site's build.
 */
const KEEPS_WARNINGS = ['--treatValidationWarningsAsErrors', 'false'];

/**
 * Clones the package `name` at the tag of `version` into `folder`, and checks the commit against npm's
 * provenance. Then it installs the clone, and writes its reference. With `builds`, it also builds the
 * clone, which writes its playground.
 */
export async function cloneRelease(
  name: string,
  version: string,
  folder: string,
  builds: boolean,
  sources: CloneSources,
): Promise<void> {
  const { run, say } = sources;
  const tag = releaseTag(name, version);
  const attestations = await sources.attestations(name, version);
  const commit = provenanceCommit(name, version, attestations);
  await run('git', ['clone', '--depth', '1', '--branch', tag, repositoryOf(name), folder], '.');
  const cloned = (await run('git', ['rev-parse', 'HEAD'], folder)).trim();
  if (cloned !== commit) {
    throw new Error(
      `The tag ${tag} is at ${cloned}, but npm's provenance of ${name} ${version} names ${commit}`,
    );
  }
  say(`${shortName(name)}: cloned ${tag} at ${commit}, the commit that npm's provenance names.`);
  await run('vp', ['install', '--frozen-lockfile'], folder);
  await run('vp', ['run', 'docs:reference', ...KEEPS_WARNINGS], folder);
  if (builds) {
    await run('vp', ['run', 'build'], folder);
  }
}

/**
 * Clones each of `names`, the packages whose reference the site in the folder `site` shows, into its
 * clones folder, each at the version that the site installs. It builds the clone of each of `built`
 * too, and refuses one that is not among `names`. It removes the clones of an earlier build first.
 */
export async function writeClones(
  site: string,
  names: readonly string[],
  built: readonly string[],
  sources: CloneSources,
): Promise<void> {
  const strangers = built.filter((name) => !names.includes(name));
  if (strangers.length > 0) {
    throw new Error(
      `--build names a package that is not among the packages to clone: ${strangers.join(', ')}. The packages are: ${names.join(', ')}`,
    );
  }
  const folder = clonesFolder(site);
  await sources.remove(folder);
  for (const name of names) {
    const { version }: { version: string } = JSON.parse(
      readFileSync(join(installedFolder(site, name), 'package.json'), 'utf8'),
    );
    await cloneRelease(name, version, join(folder, shortName(name)), built.includes(name), sources);
  }
}
