import path from 'node:path';
import { describe, expect, it } from 'vite-plus/test';
import type { DocsConfig } from '../../shared/docs.ts';
import { deadLinksError } from './site-errors.ts';
import { buildSite, inOrder } from './site.ts';
import { anchorsOf, pageReading, searchFiles, siteMap, sitemap } from './site-pages.ts';

/** A compile's documents, by their full paths. */
const FILES: Record<string, string> = {
  '/book/README.md': [
    '# Home',
    'Intro.',
    '## Contents',
    '* [The Guide](guide/README.md)',
    '* [Alone](alone.md)',
    '* [Outside](../elsewhere.md)',
    '* [Missing](missing.md)',
    'See [part two](guide/step.md#do-it), [the top](#contents), [mail](mailto:a@b.c).',
  ].join('\n\n'),
  '/book/guide/README.md': ['# Guide', '* [Step](step.md)', '* [Deep](deep/page.md)'].join('\n\n'),
  '/book/guide/step.md': [
    '# Step',
    '## Do it',
    'Go [home](../README.md), [on the site](https://docs.test/guide/step#do-it), [round](https://docs.test), [by path](/guide), [nowhere](#nope), [odd](bad%zz.md) and [odd too](#%zz).',
    '[ref]: https://docs.test/guide',
  ].join('\n\n'),
  '/book/guide/deep/page.md': 'Words only.',
  '/book/alone.md': '## Only Sub\n\nText.',
  '/elsewhere.md': '# Elsewhere',
  '/split/README.md': [
    '# Split',
    'Before.',
    '## One',
    '### Inner',
    'See [two](#two) and [the guide](https://docs.test/guide#guide).',
    '## Two',
    'Back to [one](#one), [inner](#inner) and [a later part](https://docs.test/split/one#inner).',
  ].join('\n\n'),
  '/notes/notes.md': 'Plain text.',
  '/one/README.md': '# Only\n\nText.',
};

const CONFIG: DocsConfig = {
  origin: 'https://docs.test',
  books: {
    '': { root: '/book', entries: ['README.md'], split: false },
    '/split': { root: '/split', entries: ['README.md'], split: true },
    '/notes': { root: '/notes', entries: ['notes.md', 'absent.md'], split: false },
    '/one': { root: '/one', entries: ['README.md'], split: true },
  },
};

const read = (file: string) => FILES[file];
const site = buildSite(CONFIG, read);
const page = (route: string) => site.pages.find((each) => each.route === route)!;

describe('a site’s pages', () => {
  it('are each book’s entries, then the documents they list in their own folder and below, in order', () => {
    expect(site.pages.map((each) => [each.route, each.title])).toEqual([
      ['/', 'Home'],
      ['/guide', 'Guide'],
      ['/guide/step', 'Step'],
      ['/guide/deep/page', 'Deep'],
      ['/alone', 'Alone'],
      ['/split', 'Split'],
      ['/split/one', 'One'],
      ['/split/two', 'Two'],
      ['/notes/notes', 'notes'],
      ['/one', 'Only'],
    ]);
  });

  it('put a front file at the path of its book, and leave out the folder that the book names', () => {
    const files: Record<string, string> = {
      '/app/landing.md': '# Welcome\n\nSee [the article](article.md).',
      '/app/article.md': '# Article\n\nBack to [the front](landing.md).',
      '/app/README.md': '# Guide\n\n* [Install](docs/install.md)\n* [More](more.md)',
      '/app/docs/install.md': '# Install\n\nSee [the guide](../README.md).',
      '/app/more.md': '# More',
    };
    const made = buildSite(
      {
        origin: 'https://docs.test',
        title: 'App',
        books: {
          '': { root: '/app', entries: ['landing.md'], split: false, front: 'landing.md' },
          '/docs': { root: '/app', entries: ['README.md'], split: false, leaveOut: 'docs' },
        },
      },
      (file) => files[file],
    );
    expect(made.title).toBe('App');
    expect(made.pages.map((each) => each.route)).toEqual([
      '/',
      '/article',
      '/docs',
      '/docs/install',
      '/docs/more',
    ]);
    expect(made.dead).toEqual([]);
    expect(made.navigation.map((each) => each.path)).toEqual(['/', '/article', '/docs']);
  });

  it('split only the files that the book names, where it names some', () => {
    const files: Record<string, string> = {
      '/app/landing.md': '# Welcome\n\nSee [the article](article.md).\n\n## One\n\n## Two',
      '/app/article.md': '# Article\n\n## Before\n\n## After',
    };
    const made = buildSite(
      {
        origin: 'https://docs.test',
        books: {
          '': { root: '/app', entries: ['landing.md'], split: ['landing.md'], front: 'landing.md' },
        },
      },
      (file) => files[file],
    );
    expect(made.pages.map((each) => each.route)).toEqual(['/', '/one', '/two', '/article']);
  });

  it('hold a split document whole on one more page, where the book names one', () => {
    const text = '# Welcome\n\nSee [one](#one).\n\n## One\n\n[Nowhere](#nope).\n\n## Two\n\nMore.';
    const made = buildSite(
      {
        origin: 'https://docs.test',
        books: {
          '/app': {
            root: '/app',
            entries: ['landing.md'],
            split: true,
            front: 'landing.md',
            whole: { 'landing.md': { path: 'whole', title: 'On One Page' } },
          },
        },
      },
      (file) => (file === '/app/landing.md' ? text : undefined),
    );
    const routes = ['/app', '/app/one', '/app/two', '/app/whole'];
    expect(made.pages.map((each) => each.route)).toEqual(routes);
    expect(made.navigation[0]!.children!.at(-1)).toEqual({
      title: 'On One Page',
      path: '/app/whole',
    });
    const whole = pageReading(made, '/app/whole')!;
    expect(whole.title).toBe('On One Page');
    expect(whole.html).toContain('<a href="#one">one</a>');
    expect(whole.html).toContain('More.');
    expect(whole.toc.map(({ id }) => id)).toEqual(['one', 'two']);
    // Search engines get one address for the text, search finds it once, and a dead link is one.
    expect(whole.address).toBe('https://docs.test/app/');
    expect(sitemap(made)).not.toContain('whole');
    expect(searchFiles(made).some(({ id }) => id.startsWith('/app/whole'))).toBe(false);
    expect(made.dead).toEqual([{ route: '/app/one', url: '#nope', reason: 'no heading' }]);
    expect(pageReading(made, '/app')!.html).toContain('<a href="/app/one">one</a>');
  });

  it('keep the order that a document lists them in, whatever the listed ones link', () => {
    const files: Record<string, string> = {
      '/kept/README.md': '# Kept\n\n* [A](docs/a.md)\n* [B](docs/b.md)\n* [C](docs/c.md)',
      '/kept/docs/a.md': '# A\n\nSee [the last](c.md) and [more](more.md).',
      '/kept/docs/b.md': '# B\n\nSee [the first](a.md).',
      '/kept/docs/c.md': '# C',
      '/kept/docs/more.md': '# More',
    };
    const kept = buildSite(
      {
        origin: 'https://docs.test',
        books: { '': { root: '/kept', entries: ['README.md'], split: false } },
      },
      (file) => files[file],
    );
    expect(kept.pages.map((each) => each.title)).toEqual(['Kept', 'A', 'More', 'B', 'C']);
    expect(inOrder(kept.navigation).map((each) => each.title)).toEqual([
      'Kept',
      'A',
      'More',
      'B',
      'C',
    ]);
  });

  it('take the site’s name from its first page, and have none with no pages', () => {
    expect(site.title).toBe('Home');
    expect(buildSite({ origin: 'https://docs.test', books: {} }, read).title).toBe('');
  });

  it('are read again when a document changes, and kept while it does not', () => {
    const changed = buildSite(CONFIG, (file) =>
      file === '/book/alone.md' ? '# Changed' : read(file),
    );
    expect(changed.pages.find((each) => each.route === '/alone')?.title).toBe('Changed');
    expect(buildSite(CONFIG, read).pages[0]!.source).toBe(site.pages[0]!.source);
  });
});

describe('the navigation', () => {
  it('groups a folder’s documents under its README, and a split document’s pages under it', () => {
    expect(site.navigation).toEqual([
      {
        title: 'Home',
        path: '/',
        children: [
          {
            title: 'Guide',
            path: '/guide',
            children: [
              { title: 'Step', path: '/guide/step' },
              { title: 'Deep', path: '/guide/deep/page' },
            ],
          },
          { title: 'Alone', path: '/alone' },
        ],
      },
      {
        title: 'Split',
        path: '/split',
        children: [
          { title: 'One', path: '/split/one' },
          { title: 'Two', path: '/split/two' },
        ],
      },
      { title: 'notes', path: '/notes/notes' },
      { title: 'Only', path: '/one' },
    ]);
    expect(inOrder(site.navigation).map((each) => each.path)).toEqual(
      site.pages.map((each) => each.route),
    );
  });

  it('groups a README’s documents under each heading it lists them under, when it has more than one', () => {
    const listed: Record<string, string> = {
      '/ref/README.md': [
        '# Ref',
        'Start with [the first](first.md).',
        '## Classes',
        '* [A](classes/a.md)',
        '* [B](classes/b.md)',
        '## Functions',
        '* [F](functions/f.md)',
        '* [A again](classes/a.md), [the site](https://docs.test) and [the top](#classes)',
      ].join('\n\n'),
      '/ref/first.md': '# First',
      '/ref/classes/a.md': '# A',
      '/ref/classes/b.md': '# B',
      '/ref/functions/f.md': '# F',
    };
    const ref = buildSite(
      {
        origin: 'https://docs.test',
        books: { '/ref': { root: '/ref', entries: ['README.md'], split: false } },
      },
      (file) => listed[file],
    );
    expect(ref.navigation).toEqual([
      {
        title: 'Ref',
        path: '/ref',
        children: [
          { title: 'First', path: '/ref/first' },
          {
            title: 'Classes',
            path: '/ref#classes',
            heading: true,
            children: [
              { title: 'A', path: '/ref/classes/a' },
              { title: 'B', path: '/ref/classes/b' },
            ],
          },
          {
            title: 'Functions',
            path: '/ref#functions',
            heading: true,
            children: [{ title: 'F', path: '/ref/functions/f' }],
          },
        ],
      },
    ]);
    expect(inOrder(ref.navigation).map((each) => each.path)).toEqual(
      ref.pages.map((each) => each.route),
    );
  });
});

/** Where the link `url` on the page at `route` leads. */
const lead = (route: string, url: string) => site.resolve(page(route), url);

describe('a link on a page', () => {
  it('to a document leads to its page, at the heading it names', () => {
    expect(lead('/', 'guide/README.md')).toBe('/guide');
    expect(lead('/', 'guide/step.md#do-it')).toBe('/guide/step#do-it');
    expect(lead('/guide/step', '../README.md')).toBe('/');
  });

  it('to the site’s own address, or a path on it, leads to that page', () => {
    expect(lead('/guide/step', 'https://docs.test/guide/step#do-it')).toBe('#do-it');
    expect(lead('/guide/step', 'https://docs.test')).toBe('/');
    expect(lead('/guide/step', '/guide/')).toBe('/guide');
    expect(lead('/split', 'https://docs.test/split/one#inner')).toBe('/split/one#inner');
  });

  it('to a heading leads to the page of its document that holds it', () => {
    expect(lead('/', '#contents')).toBe('#contents');
    expect(lead('/split/one', '#two')).toBe('/split/two');
    expect(lead('/split/two', '#inner')).toBe('/split/one#inner');
    expect(lead('/split/one', 'https://docs.test/guide#guide')).toBe('/guide');
  });

  it('elsewhere is left as written', () => {
    expect(lead('/', 'mailto:a@b.c')).toBe('mailto:a@b.c');
    expect(lead('/', 'https://example.com/x')).toBe('https://example.com/x');
  });

  it('to nothing on the site leads nowhere, and is listed with the heading a page lacks', () => {
    expect(lead('/', 'missing.md')).toBeNull();
    expect(lead('/', '../elsewhere.md')).toBeNull();
    expect(lead('/', 'https://docs.test/nope')).toBeNull();
    expect(lead('/guide/step', '#nope')).toBe('#nope');
    expect(lead('/split', '#nope')).toBe('#nope');
    expect(lead('/', 'guide/step.md#nope')).toBe('/guide/step#nope');
    expect(site.dead).toEqual([
      { route: '/', url: '../elsewhere.md', reason: 'no page' },
      { route: '/', url: 'missing.md', reason: 'no page' },
      { route: '/guide/step', url: '#nope', reason: 'no heading' },
      { route: '/guide/step', url: 'bad%zz.md', reason: 'no page' },
      { route: '/guide/step', url: '#%zz', reason: 'no heading' },
    ]);
  });

  it('that leads nowhere stops the site, with each such link and the page it is on', () => {
    expect(deadLinksError(site)?.message).toBe(
      [
        '5 links lead to no page or heading of the site:',
        '* / links ../elsewhere.md: no page',
        '* / links missing.md: no page',
        '* /guide/step links #nope: no heading',
        '* /guide/step links bad%zz.md: no page',
        '* /guide/step links #%zz: no heading',
      ].join('\n'),
    );
    const one = { ...site, dead: site.dead.slice(0, 1) };
    expect(deadLinksError(one)?.message).toMatch(/^1 link leads to no page or heading/);
    expect(deadLinksError({ ...site, dead: [] })).toBeUndefined();
  });
});

/** A site that serves `/built` at `/app/demo/`, with one page, which links `url`. */
const linked = (url: string) =>
  buildSite(
    {
      origin: 'https://docs.test',
      books: { '': { root: '/book', entries: ['README.md'], split: false } },
      served: { '/app/demo/': '/built' },
    },
    (file) => (file === '/book/README.md' ? `# Home\n\n[demo](${url})` : undefined),
  );
/** Where the link `url` of that page leads, and why it is dead, when it is. */
function leads(url: string) {
  const { pages, resolve, dead } = linked(url);
  return { link: resolve(pages[0]!, url), dead: dead.map((each) => each.reason) };
}

describe('a book whose root is relative', () => {
  it('starts in the working directory, and keeps the links and the navigation of its pages', () => {
    const files = new Map([
      [path.resolve('../book/README.md'), '# Home\n\n[Part](guide/part.md)'],
      [path.resolve('../book/guide/part.md'), '# Part\n\n[Home](../README.md)'],
    ]);
    const { navigation, dead } = buildSite(
      {
        origin: 'https://docs.test',
        books: { '': { root: '../book', entries: ['README.md'], split: false } },
      },
      (file) => files.get(path.resolve(file)),
    );
    expect(dead).toEqual([]);
    expect(navigation).toEqual([
      { title: 'Home', path: '/', children: [{ title: 'Part', path: '/guide/part' }] },
    ]);
  });
});

describe('a link to a path that the site serves and that is no page', () => {
  it('leads there as written, with its slash, its query and its anchor', () => {
    expect(leads('/app/demo/')).toEqual({ link: '/app/demo/', dead: [] });
    expect(leads('https://docs.test/app/demo/')).toEqual({ link: '/app/demo/', dead: [] });
    expect(leads('https://docs.test/app/demo/?path=/story/a--b#top')).toEqual({
      link: '/app/demo/?path=/story/a--b#top',
      dead: [],
    });
  });

  it('is dead without its slash, or at a path that nobody named', () => {
    for (const url of ['/app/demo', '/app/demo/other', '/app/', 'https://docs.test/app/demos/']) {
      expect(leads(url)).toEqual({ link: null, dead: ['no page'] });
    }
  });

  it('elsewhere is left as written, even at a path that the site serves', () => {
    const url = 'https://example.com/app/demo/';
    expect(leads(url)).toEqual({ link: url, dead: [] });
  });

  it('adds no page and no row to the navigation', () => {
    const { pages, navigation } = linked('/app/demo/');
    expect(pages.map((each) => each.route)).toEqual(['/']);
    expect(navigation).toEqual([{ title: 'Home', path: '/' }]);
  });
});

/** The navigation of one book that names a package, whose folder holds `manifest`. */
const navigationWith = (manifest: string | undefined) =>
  buildSite(
    {
      origin: 'https://docs.test',
      books: {
        '': { root: '/one', entries: ['README.md'], split: false, package: '/pack' },
        '/notes': { root: '/notes', entries: ['notes.md'], split: false },
      },
    },
    (file) => (file === path.join('/pack', 'package.json') ? manifest : FILES[file]),
  ).navigation;

describe('the package that a book documents', () => {
  const notes = { title: 'notes', path: '/notes/notes' };

  it('is on the links at the top of its book alone, at the version in its package.json', () => {
    expect(navigationWith('{ "name": "pack", "version": "1.2.3-rc.1", "private": true }')).toEqual([
      { title: 'Only', path: '/', package: { name: 'pack', version: '1.2.3-rc.1' } },
      notes,
    ]);
  });

  it('is none where the site has no such package, or it has no version', () => {
    const without = [{ title: 'Only', path: '/' }, notes];
    expect(navigationWith(undefined)).toEqual(without);
    expect(navigationWith('{ "name": "pack" }')).toEqual(without);
  });
});

describe('what every page shows of the site', () => {
  it('is its name and navigation, with nothing for search', () => {
    expect(siteMap(site)).toEqual({ title: 'Home', navigation: site.navigation });
  });

  it('names the paths it serves that are no page, when there are any', () => {
    const serving = buildSite({ ...CONFIG, served: { '/app/demo/': '/built' } }, read);
    expect(siteMap(serving)).toEqual({
      title: 'Home',
      navigation: serving.navigation,
      served: ['/app/demo/'],
    });
  });

  it('lists each page for search engines at its full address, with what XML and an address escape', () => {
    const made = buildSite(
      { ...CONFIG, books: { '/a & b': { root: '/one', entries: ['README.md'], split: true } } },
      read,
    );
    expect(sitemap(made)).toBe(
      [
        '<?xml version="1.0" encoding="UTF-8"?>',
        '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
        '  <url><loc>https://docs.test/a%20&amp;%20b/</loc></url>',
        '</urlset>',
        '',
      ].join('\n'),
    );
    expect(sitemap(site).match(/<loc>/g)).toHaveLength(site.pages.length);
    expect(sitemap(site)).toContain('<loc>https://docs.test/</loc>');
  });

  it('says that its open pages stay in tabs, when they do', () => {
    expect(siteMap(buildSite({ ...CONFIG, tabs: true }, read))).toMatchObject({ tabs: true });
  });

  it('says that the site draws its first page itself, where it does', () => {
    const made = buildSite({ ...CONFIG, ownFront: true }, read);
    expect(siteMap(made)).toMatchObject({ ownFront: true });
    expect(siteMap(site)).not.toHaveProperty('ownFront');
  });

  it('names the page its releases follow, when the site lists them', () => {
    expect(siteMap(site, '/last')).toEqual({
      title: 'Home',
      navigation: site.navigation,
      releases: '/last',
    });
  });
});

describe('the anchors of a page', () => {
  it('are those of each of its headings, and none for a page the site does not have', () => {
    expect(anchorsOf(site, '/guide/step')).toEqual(['step', 'do-it']);
    expect(anchorsOf(site, '/nope')).toEqual([]);
  });
});

describe('what search looks through', () => {
  it('is each page and section', () => {
    const files = searchFiles(site);
    expect(files.filter((file) => file.id.startsWith('/split'))).toEqual([
      { id: '/split', title: 'Split', titles: [], level: 1, content: 'Before.' },
      { id: '/split/one', title: 'One', titles: [], level: 1, content: '' },
      {
        id: '/split/one#inner',
        title: 'Inner',
        titles: ['One'],
        level: 2,
        content: 'See two and the guide.',
      },
      {
        id: '/split/two',
        title: 'Two',
        titles: [],
        level: 1,
        content: 'Back to one, inner and a later part.',
      },
    ]);
    expect(files.find((file) => file.id === '/alone#only-sub')).toEqual({
      id: '/alone#only-sub',
      title: 'Only Sub',
      titles: ['Alone'],
      level: 2,
      content: 'Text.',
    });
  });

  it('titles each section for search by the headings it is under', () => {
    const nested = buildSite(CONFIG, (file) =>
      file === '/book/README.md' ? '# A\n\n## B\n\n### C\n\n## D' : read(file),
    );
    expect(
      searchFiles(nested)
        .filter((file) => file.id.startsWith('/#'))
        .map(({ id, titles }) => [id, titles]),
    ).toEqual([
      ['/#b', ['A']],
      ['/#c', ['A', 'B']],
      ['/#d', ['A']],
    ]);
  });
});

describe('a page', () => {
  it('shows its document’s part, its headings, and the pages before and after it', () => {
    const one = pageReading(site, '/split/one/')!;
    expect(one.title).toBe('One');
    expect(one.html).toContain('<h1 id="one"><a href="#one">One</a></h1>');
    expect(one.html).toContain('<a href="/split/two">two</a>');
    expect(one.toc).toEqual([{ id: 'inner', text: 'Inner', depth: 2 }]);
    expect(one.surround).toEqual([
      { title: 'Split', path: '/split' },
      { title: 'Two', path: '/split/two' },
    ]);
  });

  it('links a reference whose definition sits on a later page of its split document', () => {
    const split = buildSite(CONFIG, (file) =>
      file === '/split/README.md'
        ? '# Split\n\n## One\n\nSee [the guide][ref].\n\n## Two\n\n[ref]: https://docs.test/guide'
        : read(file),
    );
    expect(pageReading(split, '/split/one')!.html).toContain(
      '<p>See <a href="/guide">the guide</a>.</p>',
    );
  });

  it('lists its headings nested by level', () => {
    const home = pageReading(
      buildSite(CONFIG, (file) =>
        file === '/book/README.md' ? '# A\n\n## B\n\n### C\n\n## D' : read(file),
      ),
      '/',
    )!;
    expect(home.toc).toEqual([
      { id: 'b', text: 'B', depth: 2, children: [{ id: 'c', text: 'C', depth: 3 }] },
      { id: 'd', text: 'D', depth: 2 },
    ]);
    expect(home.surround[0]).toBeNull();
  });

  it('is nothing where the site has none', () => {
    expect(pageReading(site, '/nope')).toBeUndefined();
    expect(pageReading(site, '/one')!.surround[1]).toBeNull();
  });
});
