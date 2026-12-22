import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vite-plus/test';
import { readDocument, siteNow } from './read.ts';

const folder = mkdtempSync(join(tmpdir(), 'docs-site-'));
writeFileSync(join(folder, 'README.md'), '# Home\n\nIntro.');

afterAll(() => rmSync(folder, { recursive: true }));

describe('a document on the disk', () => {
  it('is its text, or nothing when there is no such file', () => {
    expect(readDocument(join(folder, 'README.md'))).toBe('# Home\n\nIntro.');
    expect(readDocument(join(folder, 'absent.md'))).toBeUndefined();
  });

  it('is nothing for a path that goes through a file', () => {
    expect(readDocument(join(folder, 'README.md', 'b.md'))).toBeUndefined();
  });

  it('stops on any other error and names the file, so no page is left out for it', () => {
    expect(() => readDocument(folder)).toThrow(`The site can't read ${folder}: Error: EISDIR`);
  });

  it('makes the site as it is now', () => {
    const site = siteNow({
      origin: 'https://docs.test',
      books: { '': { root: folder, entries: ['README.md'], split: false } },
    });
    expect(site.pages.map((page) => [page.route, page.title])).toEqual([['/', 'Home']]);
  });
});
