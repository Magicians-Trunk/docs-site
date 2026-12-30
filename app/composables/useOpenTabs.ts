import { computed, nextTick, onMounted, watch } from 'vue';
import type { Ref } from 'vue';
import { withoutTrailingSlash } from 'ufo';
import { navigateTo, useRoute, useState } from '#imports';
import { useScrollPlaces } from './useScrollPlaces.ts';

/** Where the state and the browser's session keep the open tabs. */
const KEY = 'docs-tabs';

/**
 * The open pages once the reader goes from one page to another. A page that is open only shows. Any
 * other takes the place of the page that the reader leaves, as a choice in GrimSpec's binder does.
 * The front page stays, so a page that opens from it gets a tab beside it.
 */
function openedFrom(tabs: string[], from: string, to: string): string[] {
  if (tabs.includes(to)) {
    return tabs;
  }
  const at = tabs.indexOf(from);
  return at > 0 ? tabs.with(at, to) : tabs.toSpliced(1, 0, to);
}

/** The pages that the session kept open, or none when there are none or they can't be read. */
function savedTabs(): string[] {
  try {
    const saved: unknown = JSON.parse(globalThis.sessionStorage.getItem(KEY) ?? '[]');
    return Array.isArray(saved) ? saved.filter((each) => typeof each === 'string') : [];
  } catch {
    return [];
  }
}

/** Keeps the open pages for the session, where its storage takes them. */
function saveTabs(tabs: string[]): void {
  try {
    globalThis.sessionStorage.setItem(KEY, JSON.stringify(tabs));
  } catch {
    // Storage that refuses, or that the browser turned off, keeps nothing: the tabs still work.
  }
}

/** Waits for the next value of `source`. Nuxt gives a route's address once the page there has drawn. */
const nextOf = (source: Ref<string>) =>
  new Promise((resolve) => {
    watch(source, resolve, { once: true });
  });

/** Takes back the tabs that the session kept, once the page is in the browser, then saves each change. */
function keepInSession(
  tabs: Ref<string[]>,
  { front, isPage, current }: { front: string; isPage: (path: string) => boolean; current: string },
): void {
  onMounted(() => {
    const others = savedTabs().filter((path) => path !== front && isPage(path));
    const kept = [front, ...new Set(others)];
    tabs.value = isPage(current) ? openedFrom(kept, front, current) : kept;
    watch(tabs, saveTabs, { immediate: true });
  });
}

/**
 * The pages that the reader has open in tabs, by path, with the front page first. The address says
 * which one shows, so a link, Back and Forward each bring the tab of their page in front. The tabs
 * last for the browser session. `isPage` says whether a path is a page of the site.
 */
export function useOpenTabs(front: string, isPage: (path: string) => boolean) {
  const route = useRoute();
  const current = computed(() => withoutTrailingSlash(route.path));
  const tabs = useState(KEY, () =>
    isPage(current.value) ? openedFrom([front], front, current.value) : [front],
  );
  const places = useScrollPlaces();
  keepInSession(tabs, { front, isPage, current: current.value });
  watch(current, (to, from) => {
    if (isPage(to)) {
      tabs.value = openedFrom(tabs.value, from, to);
    }
  });
  watch(tabs, (now) => {
    places.value = Object.fromEntries(
      Object.entries(places.value).filter(([path]) => now.includes(path)),
    );
  });

  return {
    /** The paths of the open pages, in the order of their tabs. */
    tabs,
    /** The path of the page that shows. */
    current,
    /**
     * Closes the tab of the page at `path`. When that page shows, the page of the next tab shows in
     * its place, or that of the tab before it when it is the last. When the focus is in the tab bar,
     * it goes to the tab that shows. When the focus is anywhere else, the close does not move it.
     */
    async close(path: string) {
      const bar = document.activeElement?.closest('[role=tablist]');
      const at = tabs.value.indexOf(path);
      if (path === current.value) {
        const shows = nextOf(current);
        await navigateTo(tabs.value[at + 1] ?? tabs.value[at - 1]);
        await shows;
      }
      tabs.value = tabs.value.filter((each) => each !== path);
      await nextTick();
      bar?.querySelector<HTMLElement>('[role=tab][aria-selected=true]')?.focus();
    },
  };
}
