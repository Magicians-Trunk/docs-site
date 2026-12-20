<script setup lang="ts">
/**
 * The site's pages as GrimSpec's binder shows a project, in Pages: each section folded until the
 * reader opens it, and left as the reader left it from page to page, and after a reload. The
 * sections that hold the page that shows open with it, so the reader sees where they are. Each row
 * is a link to its page. The keys are the shared tree's (see: @magicians/ui, useTreeKeys). They
 * move only the focus, and Return or Space opens the page.
 */
import { computed, nextTick, onMounted, shallowRef, useTemplateRef, watch } from 'vue';
import { withoutTrailingSlash } from 'ufo';
import { navigateTo, useRoute } from '#imports';
import { NuxtLink } from '#components';
import MagiciansTree from '@magicians/ui/app/tree/MagiciansTree.vue';
import MagiciansTreeFold from '@magicians/ui/app/tree/MagiciansTreeFold.vue';
import { useTreeFolds } from '@magicians/ui/app/tree/useTreeFolds.ts';
import { flatRows, rowsOf } from '@magicians/ui/app/tree/rows.ts';
import type { Row } from '@magicians/ui/app/tree/rows.ts';
import { useTreeKeys } from '@magicians/ui/app/tree/useTreeKeys.ts';
import type { NavItem } from '../../shared/docs.ts';
import { holdersOf, pageItemsOf } from '../binder/page-items.ts';
import type { PageItem } from '../binder/page-items.ts';
import { linkSays } from '../utils/link-says.ts';

/** How far a row sits in for each level of depth, in rem. */
const indentRem = 0.75;

const props = defineProps<{ navigation: NavItem[] }>();

const route = useRoute();
const items = computed(() => pageItemsOf(props.navigation));
const { open, toggle, unfold, foldAll } = useTreeFolds('docs-pages', {
  openDepth: 0,
  session: true,
});
const roots = computed(() => rowsOf(items.value, open));
const rows = computed(() => flatRows(roots.value));
/** The page that shows: its row is the chosen one. */
const current = computed(() => withoutTrailingSlash(route.path));
/** The row the keys are on, once the reader has moved there. */
const focused = shallowRef<string>();
/** Whether the tree shows the row of item `id`. */
function showing(id: string | undefined) {
  return rows.value.some(({ item }) => item.id === id);
}

/** The one row Tab stops on: the one the keys are on, the page that shows, or the first. */
function tabStopNow() {
  if (showing(focused.value)) {
    return focused.value;
  }
  return showing(current.value) ? current.value : rows.value[0]?.item.id;
}
const tabStop = computed(tabStopNow);

/** Opens the sections that hold the page that shows, and leaves every other as it is. */
function openHolders() {
  for (const { id } of holdersOf(items.value, current.value) ?? []) {
    unfold(id, true);
  }
}
watch(current, openHolders, { immediate: true });

const tree = useTemplateRef<HTMLElement>('tree');

/**
 * Brings the row of the page that shows into view in Pages, once its sections are open. A page the
 * site has not got has no row.
 */
async function revealCurrent() {
  await nextTick();
  if (showing(current.value)) {
    rowElement(current.value).scrollIntoView({ block: 'nearest' });
  }
}
onMounted(revealCurrent);
watch(current, revealCurrent);

/** The tree item of a row. */
function rowElement(id: string): HTMLElement {
  return tree.value!.querySelector<HTMLElement>(`[data-item="${CSS.escape(id)}"]`)!.parentElement!;
}

/** Puts the keys on a row, if there is one there. */
function moveTo(row: Row<PageItem> | undefined) {
  if (!row) {
    return;
  }
  focused.value = row.item.id;
  void nextTick(() => rowElement(row.item.id).focus());
}

const { pressed } = useTreeKeys({
  rows,
  nameOf: (item) => item.title,
  open,
  toggle,
  foldAll,
  moveTo,
  chose: ({ item }) => void navigateTo(item.path),
});

/** The name a row goes by. */
function nameOf(item: PageItem) {
  return item.title;
}

/** What a click on a row does, as its tooltip. */
function says(item: PageItem) {
  return linkSays(item.heading);
}

/** How far a row sits in for its depth. */
function indentOf(depth: number) {
  return `${depth * indentRem}rem`;
}
</script>

<template>
  <div ref="tree" class="contents">
    <MagiciansTree
      class="text-sm"
      role="tree"
      aria-label="Pages"
      :rows="roots"
      :selected="[current]"
      :showing="current"
      :tab-stop="tabStop"
      :name-of="nameOf"
      :says="says"
      @keydown="pressed"
    >
      <template #default="{ row, current: here }">
        <div
          class="flex items-center rounded"
          :class="here ? 'bg-muted ring-1 ring-primary ring-inset' : ''"
          :style="{ paddingInlineStart: indentOf(row.depth) }"
          :data-item="row.item.id"
        >
          <MagiciansTreeFold
            :open="open(row)"
            :holds="row.item.children.length > 0"
            :says="`${open(row) ? 'Hides' : 'Shows'} the pages in ${row.item.title}`"
            @toggle="toggle(row)"
          />
          <NuxtLink
            :to="row.item.path"
            tabindex="-1"
            aria-hidden="true"
            class="min-w-0 flex-1 truncate py-1"
            :title="linkSays(row.item.heading)"
            @click="moveTo(row)"
            @mousedown.prevent
          >
            {{ row.item.title }}
          </NuxtLink>
        </div>
      </template>
    </MagiciansTree>
  </div>
</template>
