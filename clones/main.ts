import { execFile } from 'node:child_process';
import { rm } from 'node:fs/promises';
import { parseArgs, promisify } from 'node:util';
import { fetchAttestations, writeClones } from './clones.ts';

const run = promisify(execFile);

/** The most that a command of the build may print, such as an install's log: 64 MiB. */
const MOST_PRINTED = 64 * 1024 * 1024;

/** Runs `command` with `args` in `cwd`, and gives what it printed. */
async function runIn(command: string, args: string[], cwd: string): Promise<string> {
  return (await run(command, args, { cwd, maxBuffer: MOST_PRINTED })).stdout;
}

const { positionals, values } = parseArgs({
  allowPositionals: true,
  options: { build: { type: 'string', multiple: true, default: [] } },
});

/**
 * `jiti main.ts <package>...`, in a site's folder: clones each package whose reference the site shows,
 * at the tag of the version that the site installs, before the site's build. `--build <package>` also
 * builds the clone of that package. Node runs no TypeScript from a `node_modules`, so jiti runs it.
 */
await writeClones(process.cwd(), positionals, values.build, {
  attestations: fetchAttestations,
  run: runIn,
  remove: (folder) => rm(folder, { recursive: true, force: true }),
  say: (line) => void process.stdout.write(`${line}\n`),
});
