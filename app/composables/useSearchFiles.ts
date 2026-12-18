import { computed, watch } from 'vue';
import { useFetch } from '#imports';
import { useContentSearch } from '@nuxt/ui/composables/useContentSearch';
import { SEARCH_FILE } from '../../shared/docs.ts';
import type { SearchFile } from '../../shared/docs.ts';

/**
 * What search looks through, loaded once, the first time the reader opens search, so no page
 * carries it. A load that fails stays, with its status, until the next open, which tries again.
 */
export function useSearchFiles() {
  const { open } = useContentSearch();
  const { data, status, error, execute } = useFetch<SearchFile[]>(SEARCH_FILE, {
    key: 'docs-search',
    server: false,
    immediate: false,
  });
  watch(open, (opened) => {
    if (opened && (status.value === 'idle' || status.value === 'error')) {
      void execute();
    }
  });
  return {
    files: computed(() => data.value ?? []),
    loading: computed(() => status.value === 'pending'),
    failure: computed(
      () =>
        error.value && {
          code: 'SEARCH_NOT_LOADED',
          message: 'The pages to search failed to load. Close search and open it again to retry.',
          status: error.value.statusCode,
        },
    ),
  };
}
