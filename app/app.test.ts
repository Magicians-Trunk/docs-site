import { mountSuspended, registerEndpoint } from '@nuxt/test-utils/runtime';
import { TOOLTIP_DELAY_MS } from '@magicians/ui/app/tooltip/useTooltip.ts';
import { afterEach, describe, expect, it, vi } from 'vite-plus/test';
import { flushPromises } from '@vue/test-utils';
import { nextTick } from 'vue';
import {
  clearError,
  clearNuxtData,
  clearNuxtState,
  createError,
  injectHead,
  useColorMode,
  useContentSearch,
  useError,
  useNuxtApp,
  useRouter,
  useToast,
} from '#imports';
import { SEARCH_FILE } from '../shared/docs.ts';
import type { SearchFile } from '../shared/docs.ts';
import { buildSite } from '../server/utils/site.ts';
import { pageReading, searchFiles } from '../server/utils/site-pages.ts';
import { crawl, serve } from '../testing/crawl.ts';
import App from './app.vue';
import ErrorPage from './error.vue';

const FILES: Record<string, string> = {
  '/book/README.md': [
    '# Home',
    'Intro.',
    '* [Step](guide/step.md)',
    '* [Last](last.md)',
    'Mail [me](mailto:a@b.c).',
  ].join('\n\n'),
  '/book/guide/step.md': [
    '# Step',
    '## Do it',
    'Go [home](../README.md), [down](#do-it), [nowhere](#nope) or [far](https://example.com).',
    'Run [a demo](https://docs.test/demo/).',
  ].join('\n\n'),
  '/book/last.md': '# Last\n\nThe end.',
};

const site = buildSite(
  {
    origin: 'https://docs.test',
    books: { '': { root: '/book', entries: ['README.md'], split: false } },
    served: { '/demo/': '/built' },
  },
  (file) => FILES[file],
);

/** Where Pages keeps what the reader folded and opened. */
const FOLDS = ['docs-pages-closed', 'docs-pages-opened'];

const mounted: { unmount: () => void }[] = [];
async function at(route: string, shown = site) {
  serve(shown);
  const page = await mountSuspended(App, { route, attachTo: document.body });
  mounted.push(page);
  return page;
}

/**
 * The page at `route` of `shown`, once its head has drawn. Nuxt renders the head anew when the page
 * finishes, and that render sets the title.
 */
async function withHeadAt(route: string, shown = site) {
  const nuxtApp = useNuxtApp();
  const rendered = new Promise<void>((resolve) => {
    const finished = nuxtApp.hook('page:finish', () => {
      finished();
      const off = injectHead().hooks!.hook('dom:rendered', () => {
        off();
        resolve();
      });
    });
  });
  const page = await at(route, shown);
  await rendered;
  return page;
}

/** The one address that the page gives a search engine. */
const canonical = () => document.querySelector('link[rel=canonical]')?.getAttribute('href');

/** The window's title once the page at `route` has drawn. */
async function titleAt(route: string) {
  await withHeadAt(route);
  return document.title;
}

afterEach(() => {
  for (const page of mounted.splice(0)) {
    page.unmount();
  }
  clearNuxtData();
  clearNuxtState(FOLDS);
  sessionStorage.clear();
  vi.restoreAllMocks();
});

/** What scrollIntoView was called on, which is always an element: anything else fails the test. */
function elementOf(each: unknown): Element {
  if (!(each instanceof Element)) {
    throw new TypeError(`scrollIntoView was called on ${String(each)}, not an element`);
  }
  return each;
}

/** What the page's one tooltip says once the pointer rests on `element`. */
async function tooltipOver(element: Element) {
  vi.useFakeTimers();
  try {
    element.dispatchEvent(new PointerEvent('pointerover', { bubbles: true }));
    await vi.advanceTimersByTimeAsync(TOOLTIP_DELAY_MS);
    return document.querySelector('[data-testid=tooltip]')?.textContent;
  } finally {
    vi.useRealTimers();
  }
}

describe('every page’s frame', () => {
  it('names the site in its title bar as a link home, beside the pages and the page', async () => {
    const page = await at('/guide/step');
    const home = page.find('[data-slot=title-bar] a[href="/"]');
    expect(home.text()).toBe('Home');
    expect(home.attributes('title')).toBe('Opens the first page');
    expect(await tooltipOver(home.element)).toBe('Opens the first page');
    expect(page.find('[role=navigation] [role=tree]').exists()).toBe(true);
    expect(page.find('[role=main] article h1').text()).toBe('Step');
    const tabs = page.findAll('[role=tab]').map((each) => each.text());
    expect(tabs).toEqual(['Pages', 'Step', 'On this page']);
  });

  it('lists the pages in Pages as it slides over a narrow window', async () => {
    vi.stubGlobal('matchMedia', (query: string) => ({ matches: false, media: query }));
    try {
      const page = await at('/guide/step');
      await page.find('button[title="Brings back Pages"]').trigger('click');
      await flushPromises();
      expect(document.body.querySelectorAll('[role=dialog] a[href="/last"]')).toHaveLength(1);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('fails when the site cannot be read', async () => {
    registerEndpoint('/api/docs/site', () => new Response(null, { status: 500 }));
    // The frame's setup fails on purpose. mountSuspended still renders the frame, but the frame's
    // components come from the setup that failed, so the render draws none and throws nothing.
    const thrown: unknown[] = [];
    const errorHandler = (error: unknown) => void thrown.push(error);
    await mountSuspended(App, { route: '/', global: { config: { errorHandler } } }).catch(
      () => undefined,
    );
    expect(useError().value).toMatchObject({ statusCode: 500 });
    expect(thrown).toEqual([]);
    await clearError();
  });

  it("shows a control's title in the one tooltip, as every app of The Trunk does", async () => {
    await at('/');
    useToast().add({ title: 'Copied' });
    await flushPromises();
    const close = document.querySelector<HTMLElement>('[title="Closes this message"]')!;
    expect(await tooltipOver(close)).toBe('Closes this message');
    expect(close.getAttribute('title')).toBe('');
  });

  it('skips past the frame to the page', async () => {
    const page = await at('/');
    await page.find('[data-skip-link]').trigger('click');
    expect(document.activeElement).toBe(page.find('[role=main] div[tabindex="-1"]').element);
  });

  it('titles the window by the page and the site', async () => {
    expect(await titleAt('/guide/step')).toBe('Step - Home');
    for (const page of mounted.splice(0)) {
      page.unmount();
    }
    expect(await titleAt('/')).toBe('Home');
  });

  it('titles the front page by the site alone, and gives each page its canonical address', async () => {
    const named = { ...site, title: 'The app' };
    await withHeadAt('/', named);
    expect([document.title, canonical()]).toEqual(['The app', 'https://docs.test/']);
    for (const page of mounted.splice(0)) {
      page.unmount();
    }
    clearNuxtData();
    await withHeadAt('/guide/step', named);
    expect([document.title, canonical()]).toEqual([
      'Step - The app',
      'https://docs.test/guide/step/',
    ]);
  });
});

describe('the version of the package that a page documents', () => {
  const PACKED: Record<string, string> = {
    ...FILES,
    '/book/package.json': '{ "name": "home", "version": "1.2.3" }',
    '/tool/package.json': '{ "name": "@docs/tool", "version": "0.4.0-rc.1" }',
    '/tool/README.md': '# Tool\n\n* [Use](use.md)',
    '/tool/use.md': '# Use',
    '/notes/README.md': '# Notes',
  };
  const packed = buildSite(
    {
      origin: 'https://docs.test',
      books: {
        '': { root: '/book', entries: ['README.md'], split: false, package: '/book' },
        '/tool': { root: '/tool', entries: ['README.md'], split: false, package: '/tool' },
        '/notes': { root: '/notes', entries: ['README.md'], split: false },
      },
    },
    (file) => PACKED[file],
  );

  /** What the title bar shows of the version, its tooltip, and what a machine reads. */
  async function versionAt(route: string) {
    const page = await withHeadAt(route, packed);
    const shown = page.find('[data-slot=title-bar] [data-slot=version]');
    return {
      text: shown.exists() ? shown.text() : undefined,
      says: shown.exists() ? shown.attributes('title') : undefined,
      meta: document.head.querySelector('meta[name="docsearch:version"]')?.getAttribute('content'),
    };
  }

  it('is beside the site’s name, on each page of the site’s own package', async () => {
    expect(await versionAt('/guide/step')).toEqual({
      text: 'v1.2.3',
      says: 'The version of home that this page documents',
      meta: '1.2.3',
    });
  });

  it('comes after the name of any other package', async () => {
    expect(await versionAt('/tool/use')).toEqual({
      text: '@docs/toolv0.4.0-rc.1',
      says: 'The version of @docs/tool that this page documents',
      meta: '0.4.0-rc.1',
    });
  });

  it('is not there on a page of a book that names no package', async () => {
    expect(await versionAt('/notes')).toEqual({
      text: undefined,
      says: undefined,
      meta: undefined,
    });
  });
});

describe('the title bar’s icon-only buttons', () => {
  it('say in their tooltips what they do', async () => {
    const page = await at('/');
    const bar = page.find('[data-slot=title-bar]');
    expect(bar.find('button[title="Searches the pages"]').exists()).toBe(true);
    expect(bar.find('button[title="Switches to dark mode"]').exists()).toBe(true);
  });

  it('say the other mode once the page is dark', async () => {
    const page = await at('/');
    useColorMode().preference = 'dark';
    try {
      await nextTick();
      const switcher = page.find('button[title="Switches to light mode"]');
      expect(switcher.attributes('aria-label')).toBe('Switch to light mode');
    } finally {
      useColorMode().preference = 'light';
    }
  });
});

/** The links of the rows Pages shows, top to bottom. */
const rowsShown = (page: Awaited<ReturnType<typeof at>>) =>
  page.findAll('[role=tree] [role=treeitem] a').map((link) => link.attributes('href'));

/** The name of the row with the focus. */
const focusedRow = () => document.activeElement?.getAttribute('aria-label');

/** Presses a key on what has the focus, and says whether the page took it. */
async function press(key: string, init: KeyboardEventInit = {}) {
  const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...init });
  document.activeElement!.dispatchEvent(event);
  await flushPromises();
  return event.defaultPrevented;
}

describe('Pages', () => {
  it('keeps each section folded until the reader opens it, and opens only those that hold the page', async () => {
    const home = await at('/');
    expect(rowsShown(home)).toEqual(['/']);
    expect(home.find('[role=treeitem]').attributes('aria-expanded')).toBe('false');
    home.unmount();
    mounted.splice(0);
    clearNuxtState(FOLDS);
    const step = await at('/guide/step');
    expect(rowsShown(step)).toEqual(['/', '/guide/step', '/last']);
    const shown = step.find('[role=treeitem][aria-current=true]');
    expect(shown.attributes('aria-label')).toBe('Step');
  });

  it('shows the whole title of a page as its tooltip only while the title is cut off', async () => {
    const step = await at('/guide/step');
    const link = step.find('[role=treeitem][aria-label=Step] a').element;
    expect(await tooltipOver(link)).toBeUndefined();
    link.dispatchEvent(new PointerEvent('pointerout', { bubbles: true }));
    Object.defineProperty(link, 'clientWidth', { configurable: true, value: 40 });
    Object.defineProperty(link, 'scrollWidth', { configurable: true, value: 120 });
    expect(await tooltipOver(link)).toBe('Step');
  });

  it('brings the row of the page that shows into view', async () => {
    const shown = vi.spyOn(Element.prototype, 'scrollIntoView').mockImplementation(() => undefined);
    try {
      await at('/guide/step');
      await flushPromises();
      const rows = shown.mock.contexts.map((each) => elementOf(each).getAttribute('aria-label'));
      expect(rows).toEqual(['Step']);
      expect(shown).toHaveBeenCalledWith({ block: 'nearest' });
      const drawn = new Promise<void>((resolve) =>
        useNuxtApp().hooks.hookOnce('page:finish', () => resolve()),
      );
      await useRouter().push('/last');
      await drawn;
      await flushPromises();
      expect(elementOf(shown.mock.contexts.at(-1)).getAttribute('aria-label')).toBe('Last');
    } finally {
      shown.mockRestore();
    }
  });

  it('stays as the reader left it from page to page, and after a reload', async () => {
    const page = await at('/guide/step');
    const fold = page.find('[role=treeitem] button[data-fold]');
    expect(fold.attributes('title')).toBe('Hides the pages in Home');
    await fold.trigger('click');
    expect(rowsShown(page)).toEqual(['/']);
    await useRouter().push('/');
    await flushPromises();
    expect(rowsShown(page)).toEqual(['/']);
    await page.find('[role=treeitem] button[data-fold]').trigger('click');
    await flushPromises();
    expect(rowsShown(page)).toEqual(['/', '/guide/step', '/last']);
    expect(JSON.parse(sessionStorage.getItem('docs-pages')!)).toEqual({
      closed: [],
      opened: ['/'],
    });
    page.unmount();
    mounted.splice(0);
    clearNuxtState(FOLDS);
    expect(rowsShown(await at('/'))).toEqual(['/', '/guide/step', '/last']);
  });

  it('puts the keys on the row of the page it shows, and opens the next page through the router with Return', async () => {
    const page = await at('/guide/step');
    const step = page.find('[role=tree]').findAll<HTMLElement>('[role=treeitem]')[1]!;
    expect(step.attributes('tabindex')).toBe('0');
    step.element.focus();
    expect(await press('ArrowDown')).toBe(true);
    expect(focusedRow()).toBe('Last');
    const router = useRouter();
    const arrived = new Promise<string>((resolve) => {
      const off = router.afterEach((to) => {
        off();
        resolve(to.path);
      });
    });
    await press('Enter');
    expect(await arrived).toBe('/last');
  });

  it('puts the keys on the row the reader clicked, and keeps the focus off its link', async () => {
    const page = await at('/guide/step');
    const link = page.find('[role=treeitem] a[href="/last"]');
    const pressed = new MouseEvent('mousedown', { bubbles: true, cancelable: true });
    link.element.dispatchEvent(pressed);
    expect(pressed.defaultPrevented).toBe(true);
    await link.trigger('click');
    await flushPromises();
    const stop = page.find('[role=treeitem][tabindex="0"]');
    expect(stop.attributes('aria-label')).toBe('Last');
    expect(focusedRow()).toBe('Last');
    await press('ArrowUp');
    expect(focusedRow()).toBe('Step');
  });
});

describe('a link to a heading', () => {
  it('brings the heading into view, on the same page at once and on another once it shows', async () => {
    const shown = vi.spyOn(Element.prototype, 'scrollIntoView').mockImplementation(() => undefined);
    try {
      await at('/');
      const router = useRouter();
      const shownNow = new Promise<void>((resolve) =>
        useNuxtApp().hooks.hookOnce('page:finish', () => resolve()),
      );
      await router.push('/guide/step#do-it');
      await shownNow;
      await flushPromises();
      const headings = () => shown.mock.contexts.filter((each) => elementOf(each).id === 'do-it');
      expect(headings()).toHaveLength(1);
      await router.push('/guide/step');
      await router.push('/guide/step#do-it');
      await flushPromises();
      expect(headings()).toHaveLength(2);
    } finally {
      shown.mockRestore();
    }
  });
});

/** Serves search's file through `answer`, and counts each time the page asks for it. */
function searchServed(answer: () => unknown) {
  const asked = { count: 0 };
  registerEndpoint(SEARCH_FILE, () => {
    asked.count += 1;
    return answer();
  });
  return asked;
}

/** The links of search's results. */
const RESULT_LINKS = '[role=dialog] [role=option] a, [role=dialog] a[role=option]';

/** The first link among search's results. */
function firstResult() {
  return document.body.querySelector(RESULT_LINKS)!;
}

/** The pages search found, by the links of its results. */
const found = () =>
  [...document.body.querySelectorAll(RESULT_LINKS)]
    .map((link) => link.getAttribute('href'))
    .filter((href) => href !== null);

/** The words search shows when it has no result. */
const empty = () => document.body.querySelector('[data-slot=empty]')?.textContent?.trim();

/** Opens search, as its button does, and waits for the pages to search to load. */
async function openSearch(page: Awaited<ReturnType<typeof at>>) {
  await page.find('header button[title="Searches the pages"]').trigger('click');
  await flushPromises();
}

/**
 * Types `term` in the search box, and runs the clock past the waits search takes before it
 * shows what it found: its 100 ms delay after the last key, and at most one result list each
 * 16 ms.
 */
async function type(term: string) {
  const input = document.body.querySelector<HTMLInputElement>('[role=dialog] input')!;
  vi.useFakeTimers();
  try {
    input.value = term;
    input.dispatchEvent(new Event('input', { bubbles: true }));
    await vi.advanceTimersByTimeAsync(100 + 16);
  } finally {
    vi.useRealTimers();
  }
}

describe('search', () => {
  afterEach(() => {
    useContentSearch().open.value = false;
  });

  it('loads what it looks through only when the reader first opens it, and once', async () => {
    const page = await at('/');
    const asked = searchServed(() => searchFiles(site));
    await flushPromises();
    expect(asked.count).toBe(0);
    await openSearch(page);
    await type('The end');
    expect(found()).toEqual(['/last']);
    await type('zzzz');
    expect(empty()).toBe('No page matches “zzzz”.');
    useContentSearch().open.value = false;
    await nextTick();
    await openSearch(page);
    expect(asked.count).toBe(1);
  });

  it('says in each theme item’s tooltip what it switches to', async () => {
    const page = await at('/');
    await openSearch(page);
    const options = [...document.body.querySelectorAll('[role=dialog] [role=option]')];
    const theme = new Map(options.map((option) => [option.textContent.trim(), option]));
    const shown = [];
    for (const name of ['System', 'Light', 'Dark']) {
      shown.push(await tooltipOver(theme.get(name)!));
    }
    expect(shown).toStrictEqual([
      "Follows the computer's light or dark mode",
      'Switches to light mode',
      'Switches to dark mode',
    ]);
  });

  it('finds the pages in the file the site serves', async () => {
    const page = await at('/');
    await openSearch(page);
    await type('Do it');
    expect(found()).toEqual(['/guide/step#do-it']);
    expect(await tooltipOver(firstResult())).toBe('Opens the page at the heading it names');
  });

  it('finds a page that leads a group of pages', async () => {
    const page = await at('/');
    await openSearch(page);
    await type('Intro');
    expect(found()).toEqual(['/']);
    expect(await tooltipOver(firstResult())).toBe('Opens the page it names');
  });

  it('says that it loads, while it does', async () => {
    const page = await at('/');
    let answer!: (files: SearchFile[]) => void;
    searchServed(() => new Promise<SearchFile[]>((resolve) => (answer = resolve)));
    await page.find('header button[title="Searches the pages"]').trigger('click');
    // The dialog draws its search a moment after it opens. The pages to search stay loading.
    await flushPromises();
    await type('Step');
    expect(empty()).toBe('Loading the pages to search...');
    answer(searchFiles(site));
    await flushPromises();
    await type('The end');
    expect(empty()).toBeUndefined();
    expect(found()).toEqual(['/last']);
  });

  it('keeps why the load failed until the next open, which tries again', async () => {
    const page = await at('/');
    searchServed(() => new Response(null, { status: 500, statusText: 'Server Error' }));
    await openSearch(page);
    await type('Step');
    expect(empty()).toMatch(/^The pages to search failed to load\. Close search and open it/);
    expect(document.body.querySelector('[data-slot=empty] details')?.textContent).toContain(
      'Status 500',
    );
    useContentSearch().open.value = false;
    await nextTick();
    const asked = searchServed(() => searchFiles(site));
    await openSearch(page);
    expect(asked.count).toBe(1);
  });

  it('names what its close button does', async () => {
    const page = await at('/');
    searchServed(() => searchFiles(site));
    await openSearch(page);
    const close = document.body.querySelector('[role=dialog] button[title="Closes the search"]');
    expect(close).not.toBeNull();
  });
});

describe('a page', () => {
  it('shows its document, its headings, and the pages before and after it', async () => {
    const page = await at('/guide/step');
    const article = page.find('article');
    expect(article.find('h1').text()).toBe('Step');
    expect(article.find('a[href="/"]').text()).toBe('home');
    const heading = page.find('[role=complementary] a[href="#do-it"]');
    expect(heading.text()).toBe('Do it');
    expect(await tooltipOver(heading.element)).toBe('Scrolls to the heading it names');
    const around = page.find('nav[aria-label="Before and after"]').findAll('a');
    expect(around.map((a) => a.attributes('href'))).toEqual(['/', '/last']);
    expect(around.map((a) => a.find('[title]').text())).toEqual(['Home', 'Last']);
    expect(await tooltipOver(around[0]!.element)).toBe('Opens the page before this one');
    expect(await tooltipOver(around[1]!.element)).toBe('Opens the page after this one');
  });

  it('opens a link to the site in place, and any other link as links open', async () => {
    const page = await at('/guide/step');
    const click = (selector: string, init: MouseEventInit = {}) => {
      const event = new MouseEvent('click', { bubbles: true, cancelable: true, ...init });
      page.find(selector).element.dispatchEvent(event);
      return event.defaultPrevented;
    };
    expect(click('article a[href="https://example.com"]')).toBe(false);
    expect(click('article a[href="/"]', { metaKey: true })).toBe(false);
    expect(click('article p')).toBe(false);
    // The site serves this path, and it is no page, so the browser loads it.
    expect(click('article a[href="/demo/"]')).toBe(false);
    const router = useRouter();
    const arrived = new Promise<string>((resolve) => {
      const off = router.afterEach((to) => {
        off();
        resolve(to.path);
      });
    });
    expect(click('article a[href="/"]')).toBe(true);
    expect(await arrived).toBe('/');
  });

  it('with no headings under its own has no list of them, and the last has nothing after', async () => {
    const page = await at('/last');
    expect(page.find('[role=complementary] a').exists()).toBe(false);
    const around = page.find('nav[aria-label="Before and after"]');
    expect(around.findAll('a').map((a) => a.attributes('href'))).toEqual(['/guide/step']);
  });

  it('opened by its address on a static host, with the slash the host adds, shows its prerendered data', async () => {
    const nuxtApp = useNuxtApp();
    nuxtApp.payload.data['docs-page-/guide/step'] = pageReading(site, '/guide/step');
    serve(site);
    // A static host serves no page's data: only what `nuxt generate` saved in the page, which the
    // app reads as it hydrates.
    const unserved = registerEndpoint('/api/docs/page', () => new Response(null, { status: 404 }));
    nuxtApp.isHydrating = true;
    const page = await mountSuspended(App, { route: '/guide/step/', attachTo: document.body });
    nuxtApp.isHydrating = false;
    mounted.push(page);
    unserved();
    expect(useError().value).toBeUndefined();
    expect(page.find('article h1').text()).toBe('Step');
  });

  it('that the site has not got fails as not found', async () => {
    const page = await at('/nope');
    expect(page.find('article').exists()).toBe(false);
    expect(useError().value).toMatchObject({ statusCode: 404 });
    await clearError();
  });

  it('that the server could not read fails with that error, not as not found', async () => {
    serve(site);
    const failed = registerEndpoint('/api/docs/page', () => new Response(null, { status: 500 }));
    mounted.push(await mountSuspended(App, { route: '/last', attachTo: document.body }));
    failed();
    expect(useError().value).toMatchObject({ statusCode: 500 });
    await clearError();
  });
});

describe('the error page', () => {
  it('says what went wrong, with the way back', async () => {
    const page = await mountSuspended(ErrorPage, {
      props: { error: createError({ statusCode: 404, statusMessage: 'Page not found' }) },
    });
    expect(page.text()).toContain('404');
    expect(page.text()).toContain('Page not found');
  });
});

describe('a navigation under test', () => {
  it('waits on no frame or timer, as Nuxt test projects turn the navigation repaint off', async () => {
    await at('/');
    vi.useFakeTimers();
    try {
      await useRouter().push('/last');
      expect(useRouter().currentRoute.value.path).toBe('/last');
    } finally {
      vi.useRealTimers();
    }
  });
});

describe('a crawl of the site', () => {
  it('reaches every page, and finds each link to no page or heading', async () => {
    const result = await crawl(site);
    expect(result.reached.toSorted()).toEqual(['/', '/guide/step', '/last']);
    expect(result.broken).toEqual(['/guide/step -> #nope']);
    const unserved = { ...site, served: [] };
    expect((await crawl(unserved)).broken).toContain('/guide/step -> /demo/');
    const misled = { ...site, resolve: () => '/missing' };
    expect((await crawl(misled)).broken).toContain('/ -> /missing');
  });

  it('reads each page as its own when the first page finishes after the crawl left it', async () => {
    const nuxtApp = useNuxtApp();
    const router = useRouter();
    const left = Promise.withResolvers<void>();
    const finished = Promise.withResolvers<void>();
    const finishedAt: string[] = [];
    const removers = [
      nuxtApp.hook('page:start', () => left.promise),
      nuxtApp.hook('page:finish', () => {
        finishedAt.push(router.currentRoute.value.path);
        finished.resolve();
      }),
      router.beforeEach(async (to) => {
        if (to.path !== '/') {
          left.resolve();
          await finished.promise;
        }
      }),
    ];
    try {
      const result = await crawl(site);
      expect(finishedAt[0]).toBe('/');
      expect(result.reached.toSorted()).toEqual(['/', '/guide/step', '/last']);
      expect(result.broken).toEqual(['/guide/step -> #nope']);
    } finally {
      for (const remove of removers) {
        remove();
      }
    }
  });
});
