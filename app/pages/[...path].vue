<script setup lang="ts">
import { onMounted } from 'vue';
import { withoutTrailingSlash } from 'ufo';
import { createError, navigateTo, useFetch, useHead, useRoute } from '#imports';
import UContentSurround from '@nuxt/ui/components/content/ContentSurround.vue';
import USeparator from '@nuxt/ui/components/Separator.vue';
import { leadsToServed } from '../../shared/docs.ts';
import type { NavItem, PageReading } from '../../shared/docs.ts';
import DocsReleases from '../components/DocsReleases.vue';
import { useShownHeadings } from '../composables/useShownHeadings.ts';
import { useSiteMap } from '../composables/useSiteMap.ts';
import { showHeading } from '../utils/heading.ts';

/**
 * A page of the site, as its document compiles, in the reader's page, in the reading look GrimSpec's
 * Preview has, with the pages before and after it at the end. The page that the site's config names
 * for its releases has them after its document. The frame shows its headings beside it. A link
 * on the page to another page of the site opens it here, with no new load of the site.
 *
 * A static host opens /page at /page/, so the page goes by its path without the slash, the one
 * form `nuxt generate` saves its data under.
 */
const route = useRoute();
const path = withoutTrailingSlash(route.path);
const site = (await useSiteMap()).data.value!;
const { data: page, error } = await useFetch<PageReading>('/api/docs/page', {
  query: { path },
  key: `docs-page-${path}`,
});
// A page that the server could not read is no page that the site has not got.
if (error.value && error.value.statusCode !== 404) {
  const { statusCode, statusMessage } = error.value;
  throw createError({ statusCode, statusMessage, fatal: true });
}
if (!page.value) {
  throw createError({ statusCode: 404, statusMessage: 'Page not found', fatal: true });
}

const { title, toc, surround } = page.value;
useShownHeadings().value = toc;
useHead({ title: title === site.title ? title : `${title} - ${site.title}` });

/**
 * The pages before and after, in the two places Nuxt UI's links take them, either left empty, each
 * with what its link does. A link there may carry a description, which these never have.
 */
const around: (NavItem & { description?: string; says: string })[] = [];
const [before, after] = surround;
if (before) {
  around[0] = { ...before, says: 'Opens the page before this one' };
}
if (after) {
  around[1] = { ...after, says: 'Opens the page after this one' };
}

// A link to one of its headings opens the page at that heading.
onMounted(() => route.hash && showHeading(route.hash));

/**
 * Opens a link to the site's own page in place. Any other link opens as links do, and so does one
 * to a path that the site serves and that is no page.
 */
function follow(event: MouseEvent) {
  const link = event.composedPath().find((each) => each instanceof HTMLAnchorElement);
  const href = link?.getAttribute('href');
  if (!href?.startsWith('/') || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) {
    return;
  }
  if (leadsToServed(site.served, href)) {
    return;
  }
  event.preventDefault();
  void navigateTo(href);
}
</script>

<template>
  <article v-if="page" class="min-h-0 flex-1 overflow-auto">
    <div class="page doc-body">
      <!-- Sanitized on the server, from the document the compile wrote. -->
      <!-- eslint-disable-next-line vue/no-v-html -->
      <div @click="follow" v-html="page.html" />
      <DocsReleases v-if="site.releases === path" />
      <nav v-if="around.length > 0" aria-label="Before and after" class="mt-12">
        <USeparator class="mb-6" />
        <UContentSurround :surround="around">
          <template #link-title="{ link }">
            <span :title="link.says">{{ link.title }}</span>
          </template>
        </UContentSurround>
      </nav>
    </div>
  </article>
</template>
