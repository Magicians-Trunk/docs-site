import { mockNuxtImport, mountSuspended } from '@nuxt/test-utils/runtime';
import { afterEach, describe, expect, it, vi } from 'vite-plus/test';
import { nextTick } from 'vue';
import { clearNuxtState } from '#imports';
import type { NavItem } from '../../shared/docs.ts';
import DocsBinder from './DocsBinder.vue';

const { navigated } = vi.hoisted(() => ({ navigated: vi.fn<(to: string) => void>() }));
mockNuxtImport('navigateTo', () => navigated);

/** Start, then Guides, which holds Writing and Compiling, then Questions. */
const NAVIGATION: NavItem[] = [
  { title: 'Start', path: '/start' },
  {
    title: 'Guides',
    path: '/guides',
    children: [
      { title: 'Writing', path: '/guides/writing' },
      { title: 'Compiling', path: '/guides/compiling' },
    ],
  },
  { title: 'Questions', path: '/questions' },
];

/** The Pages each test mounted, which `afterEach` unmounts, even when the test fails. */
const mounted: { unmount: () => void }[] = [];

/** Pages, on the page Start, with the keys on Start's row. */
async function pagesOnStart() {
  const pages = await mountSuspended(DocsBinder, {
    attachTo: document.body,
    props: { navigation: NAVIGATION },
    route: '/start',
  });
  mounted.push(pages);
  pages.find<HTMLElement>('[role=treeitem][aria-label=Start]').element.focus();
  return pages;
}

/** Presses a key on the row with the focus, and says whether Pages took it. */
async function press(key: string, more: KeyboardEventInit = {}) {
  const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...more });
  document.activeElement!.dispatchEvent(event);
  await nextTick();
  return event.defaultPrevented;
}

/** The name of the row with the focus. */
const focused = () => document.activeElement!.getAttribute('aria-label');

/** The names of the rows that show, top to bottom. */
const shown = (pages: Awaited<ReturnType<typeof pagesOnStart>>) =>
  pages.findAll('[role=treeitem]').map((row) => row.attributes('aria-label'));

/** Puts the page on a Mac, or on another system. */
const onSystem = (platform: 'MacIntel' | 'Win32') =>
  vi.spyOn(globalThis.navigator, 'platform', 'get').mockReturnValue(platform);

afterEach(() => {
  for (const pages of mounted.splice(0)) {
    pages.unmount();
  }
  clearNuxtState(['docs-pages-closed', 'docs-pages-opened']);
  sessionStorage.clear();
  navigated.mockClear();
  vi.restoreAllMocks();
});

describe('the keys of Pages', () => {
  it('move the focus with Up and Down, no further than the first row, and unfold, go into, go out of and fold a section with Right and Left', async () => {
    const pages = await pagesOnStart();
    expect(await press('ArrowUp')).toBe(true);
    expect(focused()).toBe('Start');
    await press('ArrowDown');
    expect(focused()).toBe('Guides');
    await press('ArrowRight');
    expect(shown(pages)).toEqual(['Start', 'Guides', 'Writing', 'Compiling', 'Questions']);
    await press('ArrowRight');
    expect(focused()).toBe('Writing');
    await press('ArrowDown');
    await press('ArrowLeft');
    expect(focused()).toBe('Guides');
    await press('ArrowLeft');
    expect(shown(pages)).toEqual(['Start', 'Guides', 'Questions']);
    await press('ArrowUp');
    expect(focused()).toBe('Start');
    expect(navigated).not.toHaveBeenCalled();
  });

  it('open the page of the row with Return or Space', async () => {
    await pagesOnStart();
    await press('ArrowDown');
    expect(await press('Enter')).toBe(true);
    await press('ArrowDown');
    expect(await press(' ')).toBe(true);
    expect(navigated.mock.calls).toEqual([['/guides'], ['/questions']]);
  });

  it('go to the row whose name starts with the letter typed', async () => {
    await pagesOnStart();
    expect(await press('q')).toBe(true);
    expect(focused()).toBe('Questions');
    expect(navigated).not.toHaveBeenCalled();
  });

  it('go to the first and last row with Option-Up and Option-Down on a Mac, where Home and End only scroll (L&L manual 6.3.2, Keyboard Navigation)', async () => {
    onSystem('MacIntel');
    await pagesOnStart();
    await press('ArrowDown', { altKey: true });
    expect(focused()).toBe('Questions');
    await press('ArrowUp', { altKey: true });
    expect(focused()).toBe('Start');
    // Nothing around the tree scrolls here, so its keys scroll the page, 480 pixels tall.
    vi.spyOn(Element.prototype, 'scrollHeight', 'get').mockReturnValue(480);
    const scroll = vi.spyOn(Element.prototype, 'scrollTo').mockReturnValue();
    expect([await press('End'), await press('Home')]).toEqual([true, true]);
    expect(focused()).toBe('Start');
    expect(scroll.mock.contexts).toEqual([document.scrollingElement, document.scrollingElement]);
    expect(scroll.mock.calls).toEqual([[{ top: 480 }], [{ top: 0 }]]);
    expect(navigated).not.toHaveBeenCalled();
  });

  it('unfold and fold a section and everything in it with Option and Right or Left on a Mac', async () => {
    onSystem('MacIntel');
    const pages = await pagesOnStart();
    await press('ArrowDown');
    await press('ArrowRight', { altKey: true });
    expect(shown(pages)).toEqual(['Start', 'Guides', 'Writing', 'Compiling', 'Questions']);
    await press('ArrowLeft', { altKey: true });
    expect(shown(pages)).toEqual(['Start', 'Guides', 'Questions']);
  });

  it('go to the first and last row with Home and End off the Mac, leave Alt with an arrow to Back and Forward, and unfold every section beside the row with *', async () => {
    onSystem('Win32');
    const pages = await pagesOnStart();
    expect(await press('ArrowDown', { altKey: true })).toBe(false);
    expect(await press('ArrowLeft', { altKey: true })).toBe(false);
    expect(focused()).toBe('Start');
    await press('End');
    expect(focused()).toBe('Questions');
    await press('Home');
    expect(focused()).toBe('Start');
    expect(await press('*', { shiftKey: true })).toBe(true);
    expect(shown(pages)).toEqual(['Start', 'Guides', 'Writing', 'Compiling', 'Questions']);
    expect(focused()).toBe('Start');
  });
});
