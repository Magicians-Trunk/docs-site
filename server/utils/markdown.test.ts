import { describe, expect, it } from 'vite-plus/test';
import { anchor, linksOf, parse, render, slugger, textOf } from './markdown.ts';

/** `markdown` as a page renders it, every link led where `resolve` says. */
function html(markdown: string, resolve: (url: string) => string | null = (url) => url, lift = 0) {
  const root = parse(markdown);
  anchor(root);
  return render(root, root.children, lift, resolve);
}

describe('a document’s text', () => {
  it('keeps markup it holds as text, inline or on lines of its own', () => {
    expect(html('About <size> on disk.')).toBe('<p>About &#x3C;size> on disk.</p>');
    expect(html('<Install>\n<Done>')).toBe('<p>&#x3C;Install><br>&#x3C;Done></p>');
    expect(html('> <Quoted>')).toContain('<p>&#x3C;Quoted></p>');
  });

  it('reads as words, a break as a space and blocks apart', () => {
    expect(textOf(parse('Line one\\\nline *two*.\n\n* a\n* b'))).toBe('Line one line two. a b');
    expect(textOf({ type: 'thematicBreak' })).toBe('');
  });

  it('lists its links and definitions in order, with their text', () => {
    expect(linksOf(parse('[A](a.md) and [B *b*](b.md)\n\n[c]: c.md'))).toEqual([
      { url: 'a.md', text: 'A' },
      { url: 'b.md', text: 'B b' },
      { url: 'c.md', text: 'c' },
    ]);
  });
});

describe('a heading’s anchor', () => {
  it('is GitHub’s: lower case, no punctuation, hyphens for spaces, numbered when repeated', () => {
    const slug = slugger();
    expect(['Keys', 'What’s New?', 'Keys', 'Keys'].map(slug)).toEqual([
      'keys',
      'whats-new',
      'keys-1',
      'keys-2',
    ]);
  });
});

/** Leads every link to a page of the site, but `gone.md` to nothing. */
const lead = (url: string) => (url === 'gone.md' ? null : `/to/${url}`);

describe('a rendered page', () => {
  it('moves headings up by its lift, each a link to itself', () => {
    expect(html('## Part', undefined, 1)).toBe('<h1 id="part"><a href="#part">Part</a></h1>');
    expect(html('# Top', undefined, 3)).toBe('<h1 id="top"><a href="#top">Top</a></h1>');
  });

  it('leaves a heading that holds a link as it is', () => {
    expect(html('## See [it](x.md)')).toBe('<h2 id="see-it">See <a href="x.md">it</a></h2>');
    expect(html('## A *b*')).toBe('<h2 id="a-b"><a href="#a-b">A <em>b</em></a></h2>');
  });

  it('points each link where it leads, or leaves its text where it leads nowhere', () => {
    expect(html('[here](a.md) and [there](gone.md)', lead)).toBe(
      '<p><a href="/to/a.md">here</a> and there</p>',
    );
    expect(html('[one][a], [two][b] and [three][c]\n\n[a]: a.md\n[b]: gone.md', lead)).toBe(
      '<p><a href="/to/a.md">one</a>, two and [three][c]</p>',
    );
  });

  it('finds a reference’s definition anywhere in its document, or leaves its text', () => {
    const root = parse('[the guide][ref]\n\nLater.\n\n[ref]: guide.md "The guide"');
    const first = root.children.slice(0, 1);
    expect(render(root, first, 0, (url) => url)).toBe(
      '<p><a href="guide.md" title="The guide">the guide</a></p>',
    );
    expect(render({ type: 'root', children: first }, first, 0, (url) => url)).toBe(
      '<p>the guide</p>',
    );
  });

  it('runs nothing a link holds', () => {
    expect(html('[x](javascript:alert(1))')).toBe('<p><a>x</a></p>');
  });

  it('colours code as the language it names, or as the language it reads as', () => {
    const named = html('```json\n{"a": 1}\n```');
    expect(named).toContain('<code class="language-json hljs">');
    expect(named).toContain('<span class="hljs-attr">"a"</span>');
    const guessed = html('```\nconst a = function () { return 1; };\n```');
    expect(guessed).toContain('<code class="hljs">');
    expect(guessed).toContain('<span class="hljs-keyword">');
    expect(html('```nolang\nplain\n```')).toContain('<code class="language-nolang hljs">plain');
  });

  it('puts a table in a box of its own', () => {
    expect(html('| a | b |\n| - | - |\n| 1 | 2 |')).toMatch(
      /^<div class="doc-table"><table>[\s\S]*<\/table><\/div>$/,
    );
  });
});
