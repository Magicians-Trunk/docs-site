<script setup lang="ts">
import type { NuxtError } from '#app';
import UError from '@nuxt/ui/components/Error.vue';
import MagiciansApp from '@magicians/ui/app/components/MagiciansApp.vue';

/** A page the site has not got, or one that failed, with the way back to the first page. */
const props = defineProps<{ error: NuxtError }>();
</script>

<template>
  <MagiciansApp>
    <UError :error="props.error" />
  </MagiciansApp>
</template>
