import { clearNuxtState } from '#imports';
import { mountSuspended } from '@nuxt/test-utils/runtime';
import { afterEach, describe, expect, it } from 'vite-plus/test';
import type { NavItem } from '../../shared/docs.ts';
import DocsBinder from './DocsBinder.vue';

/** A page whose README lists its pages under a heading, as a split book's navigation has it. */
const NAVIGATION: NavItem[] = [
  {
    title: 'Home',
    path: '/',
    children: [
      {
        title: 'Guides',
        path: '/#guides',
        heading: true,
        children: [{ title: 'Step', path: '/step' }],
      },
    ],
  },
];

afterEach(() => {
  clearNuxtState(['docs-pages-closed', 'docs-pages-opened']);
  sessionStorage.clear();
});

describe('a row of Pages', () => {
  it('has its title as its tooltip, which shows only while the title is cut off', async () => {
    const pages = await mountSuspended(DocsBinder, {
      props: { navigation: NAVIGATION },
      route: '/step',
    });
    const row = pages.find('[role=treeitem][aria-label=Guides]');
    expect(row.attributes('title')).toBe('Guides');
    expect(row.find('a').attributes('title')).toBe('Guides');
    const step = pages.find('[role=treeitem][aria-label=Step]');
    expect(step.find('a').attributes('title')).toBe('Step');
    expect(step.find('a').attributes('data-tooltip')).toBe('name');
    pages.unmount();
  });
});
