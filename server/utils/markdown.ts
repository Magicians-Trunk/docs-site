import type { Element, ElementContent } from 'hast';
import { defaultSchema, sanitize } from 'hast-util-sanitize';
import type { Schema } from 'hast-util-sanitize';
import { toHtml } from 'hast-util-to-html';
import { common, createLowlight } from 'lowlight';
import type {
  Code,
  Definition,
  Heading,
  Html,
  Link,
  Nodes,
  Parent,
  Root,
  RootContent,
} from 'mdast';
import { fromMarkdown } from 'mdast-util-from-markdown';
import { gfmFromMarkdown } from 'mdast-util-gfm';
import { defaultHandlers, toHast } from 'mdast-util-to-hast';
import type { Handlers } from 'mdast-util-to-hast';
import { gfm } from 'micromark-extension-gfm';

/** The deepest heading level, h6. */
const deepestHeading = 6;

const lowlight = createLowlight(common);

/**
 * What a page may hold: what GitHub allows, with the ids the site gives headings unprefixed, so a
 * link to `#anchor` finds its heading, and the classes the site gives code and tables.
 */
const schema: Schema = {
  ...defaultSchema,
  clobberPrefix: '',
  attributes: {
    ...defaultSchema.attributes,
    code: [['className', /^language-./, 'hljs']],
    span: [['className', /^hljs-/]],
    div: [['className', 'doc-table']],
  },
};

/**
 * Whether `node` is an email link that `markdown` does not write as one. GitHub's Markdown links each
 * bare address, and reads one in a path such as `fs-node@4.80.1_tslib`. A link that the document
 * writes starts with `<` or `[`.
 */
function isBareAddress(node: Nodes, markdown: string): node is Link {
  return (
    node.type === 'link' &&
    node.url.startsWith('mailto:') &&
    !/[<[]/.test(markdown.charAt(node.position?.start.offset ?? markdown.length))
  );
}

/** Puts the text of each bare address under `node`, read from `markdown`, in place of its link. */
function unlinkAddresses(node: Nodes, markdown: string): void {
  if (!('children' in node)) {
    return;
  }
  const { children }: Parent = node;
  for (const [at, child] of children.entries()) {
    if (isBareAddress(child, markdown)) {
      children[at] = { type: 'text', value: textOf(child) };
    } else {
      unlinkAddresses(child, markdown);
    }
  }
}

/**
 * The Markdown tree of `markdown`, with the extensions to Markdown that GitHub reads, but for its
 * links on bare email addresses, which stay text.
 */
export function parse(markdown: string): Root {
  const root = fromMarkdown(markdown, {
    extensions: [gfm()],
    mdastExtensions: [gfmFromMarkdown()],
  });
  unlinkAddresses(root, markdown);
  return root;
}

/** The nodes whose parts read as separate words: blocks, lists, tables and their rows. */
const BLOCKS = new Set([
  'root',
  'blockquote',
  'list',
  'listItem',
  'table',
  'tableRow',
  'tableCell',
  'footnoteDefinition',
]);

/** The nodes markup on lines of its own can sit in. */
const BLOCK_PARENTS = new Set(['root', 'blockquote', 'listItem', 'footnoteDefinition']);

/** A node's text, as a heading's anchor, the navigation and search read it. */
export function textOf(node: Nodes): string {
  if (node.type === 'break') {
    return ' ';
  }
  if ('value' in node) {
    return node.value;
  }
  if (!('children' in node)) {
    return '';
  }
  return node.children.map((child) => textOf(child)).join(BLOCKS.has(node.type) ? ' ' : '');
}

/**
 * The anchors GitHub gives headings: lower case, punctuation dropped, each space a hyphen, and a
 * number after a repeat. The documents link their own headings by these.
 */
export function slugger(): (text: string) => string {
  const seen = new Map<string, number>();
  return (text) => {
    const base = text
      .toLowerCase()
      .replaceAll(/[^\p{L}\p{N}\s_-]/gu, '')
      .replaceAll(/\s/g, '-');
    const before = seen.get(base);
    seen.set(base, (before ?? -1) + 1);
    return before === undefined ? base : `${base}-${before + 1}`;
  };
}

/** A heading, with its anchor and where it stands among the document's top-level nodes. */
export interface Anchor {
  heading: Heading;
  id: string;
  index: number;
}

/** Gives each heading of `root` its anchor, as the id it renders with, and lists them in order. */
export function anchor(root: Root): Anchor[] {
  const slug = slugger();
  return root.children.flatMap((node, index) => {
    if (node.type !== 'heading') {
      return [];
    }
    const id = slug(textOf(node));
    node.data = { hProperties: { id } };
    return [{ heading: node, id, index }];
  });
}

/** A link as a document writes it: where it points, and its text. */
export interface Linked {
  url: string;
  text: string;
}

/** Every link and link definition under `node`, in order. */
export function linksOf(node: Nodes): Linked[] {
  if (node.type === 'definition') {
    return [{ url: node.url, text: node.identifier }];
  }
  if (node.type === 'link') {
    return [{ url: node.url, text: textOf(node) }];
  }
  if (!('children' in node)) {
    return [];
  }
  return node.children.flatMap((child) => linksOf(child));
}

const element = (
  tagName: string,
  properties: Element['properties'],
  children: ElementContent[],
): Element => ({ type: 'element', tagName, properties, children });

/** A code block, coloured as the language it names, or as the language it reads as, if any. */
function highlighted({ lang, value }: Code): Element {
  const tree =
    lang && lowlight.registered(lang)
      ? lowlight.highlight(lang, value)
      : lowlight.highlightAuto(value);
  const colours = tree.children.filter((child) => child.type !== 'doctype');
  const className = [...(lang ? [`language-${lang}`] : []), 'hljs'];
  return element('pre', {}, [
    element('code', { className }, tree.data?.language ? colours : [{ type: 'text', value }]),
  ]);
}

/** A heading's level, `lift` levels up, and never above h1 or below h6. */
export const lifted = (depth: number, lift: number) =>
  Math.min(deepestHeading, Math.max(1, depth - lift));

/**
 * How a page writes its document. Each heading moves up by `lift` levels, and gets a link to
 * itself. Each link points where `resolve` says, or stays as its text where it names nothing.
 * Each code block gets its colours, and each table goes in a box it scrolls in. Markup that the
 * document holds, such as `<Install>`, which names a button, stays as the text it is.
 */
function handlers(lift: number, resolve: (url: string) => string | null): Handlers {
  return {
    heading(state, node: Heading) {
      const own = defaultHandlers.heading(state, node);
      const linked = linksOf(node).length > 0;
      const children = linked
        ? own.children
        : [element('a', { href: `#${String(own.properties.id)}` }, own.children)];
      return { ...own, tagName: `h${lifted(node.depth, lift)}`, children };
    },
    link(state, node) {
      const url = resolve(node.url);
      return url === null ? state.all(node) : defaultHandlers.link(state, { ...node, url });
    },
    linkReference(state, node) {
      const definition = state.definitionById.get(node.identifier.toUpperCase());
      if (!definition) {
        return state.all(node);
      }
      const url = resolve(definition.url);
      if (url === null) {
        return state.all(node);
      }
      const { title } = definition;
      return defaultHandlers.link(state, { type: 'link', url, title, children: node.children });
    },
    code: (_state, node) => highlighted(node),
    table: (state, node) =>
      element('div', { className: ['doc-table'] }, [defaultHandlers.table(state, node)]),
    html(_state, node: Html, parent) {
      // Markup on a line of its own is a block, and reads as a paragraph of its lines.
      if (!BLOCK_PARENTS.has(parent!.type)) {
        return { type: 'text', value: node.value };
      }
      const lines = node.value.split('\n');
      return element(
        'p',
        {},
        lines.flatMap((value, at): ElementContent[] => [
          ...(at > 0 ? [element('br', {}, [])] : []),
          { type: 'text', value },
        ]),
      );
    },
  };
}

/** Every link definition under `node`, in order. */
function definitionsOf(node: Nodes): Definition[] {
  if (node.type === 'definition') {
    return [node];
  }
  if (!('children' in node)) {
    return [];
  }
  return node.children.flatMap((child) => definitionsOf(child));
}

/**
 * `nodes` of `document`, as the sanitized HTML of a page. A reference link finds its definition
 * anywhere in the document, so a page split from it links as the whole document does.
 */
export function render(
  document: Root,
  nodes: RootContent[],
  lift: number,
  resolve: (url: string) => string | null,
): string {
  const children = [...definitionsOf(document), ...nodes];
  const tree = toHast({ type: 'root', children }, { handlers: handlers(lift, resolve) });
  return toHtml(sanitize(tree, schema));
}
