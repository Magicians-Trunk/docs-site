<script setup lang="ts">
import type { ButtonProps, ContentSearchItem } from '@nuxt/ui';
import { computed, nextTick, onMounted, provide, shallowRef, useTemplateRef, watch } from 'vue';
import type { ButtonHTMLAttributes } from 'vue';
import { withoutTrailingSlash } from 'ufo';
import { createError, navigateTo, useAppConfig, useColorMode, useHead, useRoute } from '#imports';
import { ClientOnly, NuxtLink, NuxtPage } from '#components';
import UBadge from '@nuxt/ui/components/Badge.vue';
import UColorModeButton from '@nuxt/ui/components/color-mode/ColorModeButton.vue';
import UContentSearch from '@nuxt/ui/components/content/ContentSearch.vue';
import UContentSearchButton from '@nuxt/ui/components/content/ContentSearchButton.vue';
import UContentToc from '@nuxt/ui/components/content/ContentToc.vue';
import MagiciansApp from '@magicians/ui/app/shell/MagiciansApp.vue';
import MagiciansReader from '@magicians/ui/app/reader/MagiciansReader.vue';
import type { ReaderPanel } from '@magicians/ui/app/reader/MagiciansReader.vue';
import MagiciansSkipLink from '@magicians/ui/app/shell/MagiciansSkipLink.vue';
import MagiciansTooltip from '@magicians/ui/app/tooltip/MagiciansTooltip.vue';
import { VERSION_META } from '../../shared/docs.ts';
import { itemAt, packageAt, pageItemsOf } from '../binder/page-items.ts';
import DocsBinder from './DocsBinder.vue';
import SearchEmpty from './SearchEmpty.vue';
import { mainKey } from '../composables/main-focus.ts';
import { searchNavigationOf } from '../composables/search-navigation.ts';
import { usePageHeadings } from '../composables/usePageHeadings.ts';
import { useSearchFiles } from '../composables/useSearchFiles.ts';
import { useOpenTabs } from '../composables/useOpenTabs.ts';
import { useShownHeadings } from '../composables/useShownHeadings.ts';
import { useSiteMap } from '../composables/useSiteMap.ts';
import { linkSays } from '../utils/link-says.ts';

/**
 * Every page's frame, in the Trunk's reader, as GrimSpec's Help reads its docs: a link past the
 * frame, a title bar with the site's name as a link home, the version of the package that the page
 * documents, search and the light or dark switch, the site's pages in Pages, the page, and its
 * headings in On this page. Every word in it is a heading of the site's own documents, the name of a
 * control or a package, a version, or what search found. On a site that keeps its open pages in tabs,
 * each has a tab beside the first page's. A site that draws its first page itself can give that page
 * panels of its own, which the visitor folds and moves. The page's one tooltip shows each control's
 * `title`, as in every app of The Trunk.
 */
const props = defineProps<{
  /** The panels of the first page, on a site that draws that page itself. */
  frontPanels?: ReaderPanel[];
}>();
defineSlots<{
  /** What fills a panel of `frontPanels`, by its id. */
  'front-panel'?(props: { id: string }): unknown;
}>();

const { data } = await useSiteMap();
if (!data.value) {
  throw createError({ statusCode: 500, statusMessage: 'The site failed to load', fatal: true });
}
const site = data.value;
const main = useTemplateRef<HTMLElement>('main');
provide(mainKey, main);
const { files, loading, failure } = useSearchFiles();

/**
 * The title of the page that shows, as the navigation names it, on the page's tab. The frame draws
 * before the page, so it has the title from the navigation it already holds.
 */
const route = useRoute();
const items = pageItemsOf(site.navigation);
/** The navigation as search reads it. */
const searchNavigation = searchNavigationOf(site.navigation);
/** The title of the page at `path`, or the site's name where no page is. */
const titleOf = (path: string) => itemAt(items, path)?.title ?? site.title;
const pageTitle = computed(() => titleOf(withoutTrailingSlash(route.path)));
/** The package that the page that shows documents, which its book names. */
const documented = computed(() => packageAt(items, withoutTrailingSlash(route.path)));
/** The path of the first page, whose tab stays. */
const FRONT = '/';
/** The package of the first page, which the site's own name stands for. */
const sitePackage = packageAt(items, FRONT);
useHead({
  meta: () => (documented.value ? [{ name: VERSION_META, content: documented.value.version }] : []),
});
/** The open pages and their tabs, on a site that keeps them. */
const open = site.tabs
  ? useOpenTabs(FRONT, (path) => itemAt(items, path) !== undefined)
  : undefined;
const openPages = computed(
  () =>
    open && {
      label: 'Open pages',
      active: open.current.value,
      tabs: open.tabs.value.map((path) => {
        const title = titleOf(path);
        return { id: path, title, says: `Shows ${title}`, closable: path !== FRONT };
      }),
    },
);
/** The headings of the page that shows, as the page gives them, which On this page lists. */
const headings = useShownHeadings();
headings.value = await usePageHeadings(withoutTrailingSlash(route.path), site);

/**
 * The icon-only buttons say in their tooltips what they do. Nuxt UI types a button by its props
 * alone, and Vue passes the `title` through to the button as an attribute.
 */
type Titled = ButtonProps & ButtonHTMLAttributes;
const colorMode = useColorMode();
/**
 * Whether the page is in the browser. A prerendered page can't know the reader's mode, so the
 * switch says the other mode once the browser has it.
 */
const inBrowser = shallowRef(false);
onMounted(() => (inBrowser.value = true));
const darkNow = computed(() => inBrowser.value && colorMode.value === 'dark');
const colorModeTitle = computed(() =>
  darkNow.value ? 'Switches to light mode' : 'Switches to dark mode',
);
const colorModeLabel = computed(() =>
  darkNow.value ? 'Switch to light mode' : 'Switch to dark mode',
);
const searchClose: Titled = { title: 'Closes the search' };
/**
 * What each of search's theme items does. Nuxt UI builds them itself, each with its own icon from
 * the app's config, so its icon says which one it is.
 */
const { icons } = useAppConfig().ui;
const THEME_SAYS = new Map<ContentSearchItem['icon'], string>([
  [icons.system, "Follows the computer's light or dark mode"],
  [icons.light, 'Switches to light mode'],
  [icons.dark, 'Switches to dark mode'],
]);
/** What a heading's link in On this page does: it scrolls the page, and loads nothing. */
const SCROLLS_TO_HEADING = 'Scrolls to the heading it names';
const PAGES = {
  label: 'Pages',
  shows: 'Shows the list of pages',
  says: 'Brings back Pages',
  said: 'the list of pages',
};
const CONTENTS = {
  label: 'On this page',
  shows: 'Shows the headings of the page',
  says: 'Brings back On this page',
  said: 'the headings',
};
/** Whether the page that shows is a first page that the site draws itself. */
const ownFront = computed(
  () => site.ownFront === true && withoutTrailingSlash(route.path) === FRONT,
);
/** On this page, but for a first page that the site draws itself, which has no headings to list. */
const contentsPanel = computed(() => (ownFront.value ? undefined : CONTENTS));
const panels = computed(() => (ownFront.value ? props.frontPanels : undefined));
/**
 * The panels of the first page go as the reader leaves it, with the link in one that opened the next
 * page. The focus that such a link had goes to the page.
 */
async function leftPanels() {
  if (document.activeElement?.closest('[data-front-panel]')) {
    await nextTick();
    main.value!.focus({ preventScroll: true });
  }
}
watch(ownFront, (now) => !now && leftPanels());
</script>

<template>
  <MagiciansApp>
    <MagiciansSkipLink label="Skip to the page" :target="() => main?.focus()" />
    <MagiciansReader
      :name="site.title"
      :pages-panel="PAGES"
      :page="pageTitle"
      :page-shows="`Shows ${pageTitle}`"
      :contents-panel="contentsPanel"
      :panels="panels"
      :open-pages="openPages"
      @activate="navigateTo"
      @close="open?.close($event)"
    >
      <template #name>
        <div class="flex min-w-0 items-center gap-2 text-xs">
          <NuxtLink
            to="/"
            class="min-w-0 truncate font-medium text-toned"
            title="Opens the first page"
            >{{ site.title }}</NuxtLink
          >
          <span
            v-if="documented"
            data-slot="version"
            class="flex min-w-0 items-center gap-2"
            :title="`The version of ${documented.name} that this page documents`"
          >
            <span
              v-if="documented.name !== sitePackage?.name"
              class="min-w-0 truncate text-muted"
              >{{ documented.name }}</span
            >
            <UBadge
              :label="`v${documented.version}`"
              color="neutral"
              variant="subtle"
              size="sm"
              class="shrink-0"
            />
          </span>
        </div>
      </template>
      <template #title-bar>
        <UContentSearchButton title="Searches the pages" size="xs" />
        <UColorModeButton :title="colorModeTitle" :aria-label="colorModeLabel" size="xs" />
      </template>
      <template #pages>
        <DocsBinder :navigation="site.navigation" />
      </template>
      <div ref="main" tabindex="-1" class="flex min-h-0 flex-1 flex-col outline-none">
        <NuxtPage :page-key="(route) => withoutTrailingSlash(route.path)" />
      </div>
      <template #contents>
        <UContentToc
          v-if="headings.length > 0"
          class="docs-headings mx-0 px-1 sm:mx-0 sm:px-1"
          :links="headings"
          highlight
          open
        >
          <template #link="{ link }">
            <span :title="SCROLLS_TO_HEADING">{{ link.text }}</span>
          </template>
        </UContentToc>
      </template>
      <template #panel="{ id }">
        <div class="contents" data-front-panel><slot name="front-panel" :id="id" /></div>
      </template>
    </MagiciansReader>
    <ClientOnly>
      <UContentSearch
        :files="files"
        :navigation="searchNavigation"
        placeholder="Search the pages"
        :loading="loading"
        :close="searchClose"
      >
        <!--
          Nuxt UI builds each result itself, and gives its link no title. The results leave their
          trailing slot empty, so what a result opens sits there, and the tooltip finds it inside
          the result's link. Each result carries its level, which the theme's items have not: a
          result at level 1 is a page, and any other a heading on one. A theme item says what it
          switches to.
        -->
        <template #item-trailing="{ item }">
          <span v-if="item.level !== undefined" :title="linkSays(item.level > 1)" />
          <span v-else :title="THEME_SAYS.get(item.icon)" />
        </template>
        <template #empty="{ searchTerm }">
          <SearchEmpty :search-term="searchTerm" :loading="loading" :failure="failure" />
        </template>
      </UContentSearch>
    </ClientOnly>
    <MagiciansTooltip />
  </MagiciansApp>
</template>
