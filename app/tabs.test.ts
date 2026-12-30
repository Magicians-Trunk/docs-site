import { mountSuspended } from '@nuxt/test-utils/runtime';
import { flushPromises } from '@vue/test-utils';
import type { VueWrapper } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test';
import { defineComponent, h, useTemplateRef } from 'vue';
import {
  clearError,
  clearNuxtData,
  clearNuxtState,
  navigateTo,
  useError,
  useNuxtApp,
  useRouter,
} from '#imports';
import { buildSite } from '../server/utils/site.ts';
import type { DocsConfig } from '../shared/docs.ts';
import { serve } from '../testing/crawl.ts';
import App from './app.vue';
import DocsFrame from './components/DocsFrame.vue';
import { useKeptFocus } from './composables/useKeptFocus.ts';

const FILES: Record<string, string> = {
  '/book/README.md': '# Home\n\n* [One](one.md)\n* [Two](two.md)\n* [Three](three.md)',
  '/book/one.md': '# One\n\n## Part\n\nSee [two](two.md).',
  '/book/two.md': '# Two',
  '/book/three.md': '# Three',
};
const CONFIG: DocsConfig = {
  origin: 'https://docs.test',
  tabs: true,
  books: { '': { root: '/book', entries: ['README.md'], split: false } },
};
const site = buildSite(CONFIG, (file) => FILES[file]);

/** Where the browser's session keeps the open tabs. */
const KEPT = 'docs-tabs';

/** What the site itself keeps while its page is open, and a reload forgets. */
const OWN_STATE = [KEPT, 'docs-scroll-places', 'docs-pages-closed', 'docs-pages-opened'];

let mounted: VueWrapper | undefined;

/** The site, opened at `route`, as a full load of the page opens it. */
async function at(route: string, shown = site) {
  close();
  serve(shown);
  mounted = await mountSuspended(App, { route, attachTo: document.body });
  await flushPromises();
}

/** Closes the site, and forgets all but what the browser's session keeps. */
function close() {
  mounted?.unmount();
  mounted = undefined;
  clearNuxtData();
  clearNuxtState(OWN_STATE);
}

/** What a storage that the browser turned off does. */
function refuse() {
  throw new Error('The storage is turned off');
}

afterEach(() => {
  close();
  vi.unstubAllGlobals();
  sessionStorage.clear();
});

const bar = () => mounted!.find('[role=tablist][aria-label="Open pages"]');
/** The open pages, with a star on the one that shows. */
const tabs = () =>
  bar()
    .findAll('[role=tab]')
    .map((tab) => `${tab.text()}${tab.attributes('aria-selected') === 'true' ? '*' : ''}`);
const tabOf = (title: string) =>
  bar()
    .findAll<HTMLElement>('[role=tab]')
    .find((tab) => tab.text() === title)!;
/** The scroll box of the page that shows. */
const article = () => mounted!.find('article').element;
/** Does `act`, which opens the page at `route`, and waits until that page has drawn. */
async function opening(route: string, act: () => Promise<unknown>) {
  const nuxtApp = useNuxtApp();
  const drawn = new Promise<void>((resolve) => {
    const off = nuxtApp.hook('page:finish', () => {
      if (useRouter().currentRoute.value.path === route) {
        off();
        resolve();
      }
    });
  });
  await act();
  await drawn;
  await flushPromises();
}
const go = (route: string) => opening(route, () => useRouter().push(route));
const press = (title: string, key: string) => tabOf(title).trigger('keydown', { key });

describe('the open pages', () => {
  it('are the first page alone at its address, and any other page beside it at its own', async () => {
    await at('/');
    expect(tabs()).toEqual(['Home*']);
    await at('/two');
    expect(tabs()).toEqual(['Home', 'Two*']);
    expect(tabOf('Two').attributes('title')).toBe('Shows Two');
  });

  it('gain a tab for a page that opens from the first, and swap the tab of any other', async () => {
    await at('/');
    await go('/one');
    await go('/two');
    expect(tabs()).toEqual(['Home', 'Two*']);
    await go('/');
    await go('/three');
    expect(tabs()).toEqual(['Home', 'Three*', 'Two']);
    await go('/two');
    expect(tabs()).toEqual(['Home', 'Three', 'Two*']);
  });

  it('go to the address of the tab that the reader chooses', async () => {
    await at('/one');
    await opening('/', () => press('One', 'Home'));
    expect(useRouter().currentRoute.value.path).toBe('/');
    expect(tabs()).toEqual(['Home*', 'One']);
  });

  it('show the page beside the one that closes, and never close the first', async () => {
    await at('/one');
    await go('/');
    await go('/two');
    expect(tabs()).toEqual(['Home', 'Two*', 'One']);
    await opening('/one', () => press('Two', 'Delete'));
    expect(tabs()).toEqual(['Home', 'One*']);
    await opening('/', () => press('One', 'Delete'));
    expect(tabs()).toEqual(['Home*']);
    await press('Home', 'Delete');
    expect(tabs()).toEqual(['Home*']);
  });

  it('give the focus to the tab that shows, once the one that had it closes', async () => {
    await at('/one');
    tabOf('One').element.focus();
    await opening('/', () => press('One', 'Delete'));
    expect(document.activeElement).toBe(tabOf('Home').element);
  });

  it('leave the focus where it is, when it is on no tab', async () => {
    await at('/one');
    const link = mounted!.find<HTMLElement>('[data-slot=title-bar] a');
    link.element.focus();
    await opening('/', () => press('One', 'Delete'));
    expect(document.activeElement).toBe(link.element);
  });

  it('follow Back and Forward, to an open page and to one whose tab another took', async () => {
    await at('/');
    await go('/one');
    await go('/two');
    await opening('/one', async () => useRouter().back());
    expect(tabs()).toEqual(['Home', 'One*']);
    await opening('/', async () => useRouter().back());
    expect(tabs()).toEqual(['Home*', 'One']);
    await opening('/one', async () => useRouter().forward());
    expect(tabs()).toEqual(['Home', 'One*']);
    await opening('/two', async () => useRouter().forward());
    expect(tabs()).toEqual(['Home', 'Two*']);
  });

  it('close behind the page that shows, and leave it', async () => {
    await at('/one');
    await go('/');
    await press('One', 'Delete');
    expect(tabs()).toEqual(['Home*']);
    expect(useRouter().currentRoute.value.path).toBe('/');
  });

  it('come back after a reload, without a page that the site no longer has', async () => {
    sessionStorage.setItem(KEPT, JSON.stringify(['/', '/one', '/gone', 7, '/one']));
    await at('/two');
    expect(tabs()).toEqual(['Home', 'Two*', 'One']);
    expect(JSON.parse(sessionStorage.getItem(KEPT)!)).toEqual(['/', '/two', '/one']);
  });

  it('start anew where the session keeps something else, or its storage refuses', async () => {
    sessionStorage.setItem(KEPT, '{}');
    await at('/one');
    expect(tabs()).toEqual(['Home', 'One*']);
    vi.stubGlobal('sessionStorage', { getItem: refuse, setItem: refuse });
    await at('/two');
    expect(tabs()).toEqual(['Home', 'Two*']);
  });

  it('stay as they are at an address that is no page', async () => {
    await at('/one');
    await useRouter()
      .push('/gone')
      .catch(() => {});
    await flushPromises();
    expect(JSON.parse(sessionStorage.getItem(KEPT)!)).toEqual(['/', '/one']);
  });

  it('leave out an address that is no page, also on a full load', async () => {
    sessionStorage.setItem(KEPT, JSON.stringify(['/', '/one']));
    await at('/gone');
    expect(useError().value).toMatchObject({ statusCode: 404 });
    expect(JSON.parse(sessionStorage.getItem(KEPT)!)).toEqual(['/', '/one']);
    await clearError();
  });
});

describe('a page in a tab', () => {
  it('shows where the reader left it, and at its top once its tab closed', async () => {
    await at('/one');
    article().scrollTop = 40;
    await mounted!.find('article').trigger('scroll');
    await go('/');
    expect(article().scrollTop).toBe(0);
    await go('/one');
    expect(article().scrollTop).toBe(40);
    await opening('/', () => press('One', 'Delete'));
    await go('/one');
    expect(article().scrollTop).toBe(0);
  });
});

/** Opens the page in the site, as the graph of a front page does. */
function openOne(event: Event) {
  event.preventDefault();
  void navigateTo('/one');
}

/** A first page that a site draws itself, with a link that opens another page in the site. */
const OwnFront = defineComponent({
  // The playground's config keeps the page by this name while another tab shows.
  name: 'FrontPage',
  setup() {
    useKeptFocus(useTemplateRef<HTMLElement>('root'));
    return () => h('div', { ref: 'root' }, h('a', { href: '/one', onClick: openOne }, 'Read one'));
  },
});

const link = () => mounted!.find<HTMLElement>('[role=main] a[href="/one"]');
/** The part of the frame that holds the page, which takes the focus. */
const main = () => mounted!.find('[role=main] div[tabindex="-1"]').element;

describe("a first page of the site's own, which stays drawn", () => {
  const own = buildSite({ ...CONFIG, ownFront: true }, (file) => FILES[file]);
  let removeFront: () => void;
  beforeEach(() => {
    removeFront = useRouter().addRoute({ path: '/', component: OwnFront });
  });
  afterEach(() => removeFront());

  it('has no On this page, which each other page has', async () => {
    await at('/', own);
    expect(mounted!.find('[role=complementary]').exists()).toBe(false);
    await go('/one');
    expect(mounted!.find('[role=complementary]').text()).toContain('Part');
  });

  it('brings the panels that the site gives it, whose links give the focus to the page they open', async () => {
    serve(own);
    const download = {
      id: 'download',
      place: 'side' as const,
      label: 'Download',
      shows: 'Shows the downloads',
      says: 'Brings back Download',
      said: 'the downloads',
    };
    mounted = await mountSuspended(DocsFrame, {
      route: '/',
      attachTo: document.body,
      props: { frontPanels: [download] },
      slots: {
        'front-panel': ({ id }: { id: string }) =>
          h('a', { href: '/one', onClick: openOne }, `What ${id} holds`),
      },
    });
    await flushPromises();
    expect(mounted.find('[role=complementary]').text()).toContain('What download holds');
    const inPanel = mounted.find<HTMLElement>('[role=complementary] a[href="/one"]');
    inPanel.element.focus();
    await opening('/one', () => inPanel.trigger('click'));
    expect(mounted.find('[role=complementary]').text()).not.toContain('Download');
    // The link went with its panel, so the focus goes to the page that it opened.
    expect(document.activeElement).toBe(main());
  });

  it('gives the focus to the page that its link opens, and to the link on the way back', async () => {
    await at('/', own);
    const { element } = link();
    element.focus();
    await opening('/one', () => link().trigger('click'));
    expect(document.activeElement).toBe(main());
    await go('/');
    expect(document.activeElement).toBe(element);
  });

  it('leaves the focus on a tab, on the way there and back', async () => {
    await at('/', own);
    link().element.focus();
    await go('/one');
    const tab = tabOf('Home').element;
    tab.focus();
    await go('/');
    expect(document.activeElement).toBe(tab);
    await go('/one');
    expect(document.activeElement).toBe(tab);
  });

  it('takes no focus where the reader had none', async () => {
    await at('/', own);
    await go('/one');
    expect(document.activeElement).toBe(document.body);
    await go('/');
    expect(document.activeElement).toBe(document.body);
  });

  it('leaves the page with the whole site, whose main goes too', async () => {
    await at('/', own);
    link().element.focus();
    await go('/one');
    await go('/');
    close();
    await flushPromises();
    expect(document.activeElement).toBe(document.body);
  });
});
