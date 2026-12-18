<script setup lang="ts">
import MagicError from '@magicians/ui/app/components/MagicError.vue';
import type { MagicErrorBody } from '@magicians/ui/app/components/MagicError.vue';

/**
 * What search shows when it has no result: that the pages to search are on their way, why they
 * failed to load, or that no page matches.
 */
const props = defineProps<{ searchTerm?: string; loading: boolean; failure?: MagicErrorBody }>();
</script>

<template>
  <p v-if="props.loading">Loading the pages to search...</p>
  <MagicError v-else-if="props.failure" :error="props.failure" />
  <p v-else-if="props.searchTerm">No page matches “{{ props.searchTerm }}”.</p>
  <p v-else>The site has no pages to search.</p>
</template>
