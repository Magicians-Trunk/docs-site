import { mountSuspended } from '@nuxt/test-utils/runtime';
import { describe, expect, it } from 'vite-plus/test';
import SearchEmpty from './SearchEmpty.vue';

const shown = async (props: InstanceType<typeof SearchEmpty>['$props']) =>
  (await mountSuspended(SearchEmpty, { props })).text();

describe('search with no result', () => {
  it('says that the pages to search are on their way', async () => {
    expect(await shown({ loading: true, searchTerm: 'step' })).toBe(
      'Loading the pages to search...',
    );
  });

  it('says that the pages to search failed to load, with the status behind Details', async () => {
    const failure = {
      code: 'SEARCH_NOT_LOADED',
      message: 'The pages failed to load.',
      status: 500,
    };
    const text = await shown({ loading: false, failure, searchTerm: 'step' });
    expect(text).toContain('The pages failed to load.');
    expect(text).not.toContain('SEARCH_NOT_LOADED');
  });

  it('says that no page matches the search', async () => {
    expect(await shown({ loading: false, searchTerm: 'step' })).toBe('No page matches “step”.');
  });

  it('says that the site has no pages to search', async () => {
    expect(await shown({ loading: false })).toBe('The site has no pages to search.');
  });
});
