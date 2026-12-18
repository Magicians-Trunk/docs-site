<script setup lang="ts">
import { createError, useFetch } from '#imports';
import UBadge from '@nuxt/ui/components/Badge.vue';
import UButton from '@nuxt/ui/components/Button.vue';
import type { ReleasesReading, TocLink } from '../../shared/docs.ts';
import { useShownHeadings } from '../composables/useShownHeadings.ts';
import { downloadLabel } from '../utils/download-label.ts';

/**
 * The releases of the site's app, after the page that its config names, as its repository's GitHub
 * Releases held them when the site was built. First come the latest release's downloads, every file
 * it holds, and the Homebrew cask, when the site names one. Then comes what changed in each release,
 * newest first, from its own notes. A pre-release offers its downloads only while there is no
 * release. Their headings follow the page's own in On this page.
 */
const { data } = await useFetch<ReleasesReading>('/api/docs/releases', { key: 'docs-releases' });
if (!data.value) {
  // The server's error says why GitHub did not list them: in the terminal, and in the build.
  throw createError({ statusCode: 502, statusMessage: 'The releases failed to load', fatal: true });
}
const { releases, cask, anchors } = data.value;
const latest = releases.find((each) => !each.prerelease) ?? releases[0];

const headings: TocLink[] = latest
  ? [
      { id: anchors.download, text: 'Download', depth: 2 },
      {
        id: anchors.changes,
        text: 'What changed',
        depth: 2,
        children: releases.map((each) => ({ id: each.id, text: each.name, depth: 3 })),
      },
    ]
  : [];
/** What a heading's link to itself does. */
const POINTS_AT_HEADING = "Points the page's address at this heading";
const shown = useShownHeadings();
shown.value = [...shown.value, ...headings];
</script>

<template>
  <p v-if="!latest">There is no published release.</p>
  <template v-else>
    <h2 :id="anchors.download">
      <a :href="`#${anchors.download}`" :title="POINTS_AT_HEADING">Download</a>
    </h2>
    <p>{{ latest.name }}, published {{ latest.published }}.</p>
    <div v-if="latest.downloads.length > 0" class="doc-downloads flex flex-wrap gap-2">
      <UButton
        v-for="download in latest.downloads"
        :key="download.file"
        :to="download.url"
        :label="downloadLabel(download)"
        :title="`Downloads ${download.file}`"
        icon="i-lucide-download"
      />
    </div>
    <p v-else>The release has no package to download.</p>
    <template v-if="latest.files.length > 0">
      <p>Every file of the release:</p>
      <ul>
        <li v-for="file in latest.files" :key="file.name">
          <a :href="file.url" title="Downloads the file">{{ file.name }}</a>
        </li>
      </ul>
    </template>
    <template v-if="cask">
      <p>On a Mac, Homebrew installs the latest release too:</p>
      <pre><code>brew install --cask {{ cask }}</code></pre>
    </template>
    <h2 :id="anchors.changes">
      <a :href="`#${anchors.changes}`" :title="POINTS_AT_HEADING">What changed</a>
    </h2>
    <section v-for="release in releases" :key="release.id">
      <h3 :id="release.id">
        <a :href="`#${release.id}`" :title="POINTS_AT_HEADING">{{ release.name }}</a>
      </h3>
      <div class="flex flex-wrap items-center gap-3">
        <span>Published {{ release.published }}</span>
        <UBadge v-if="release.prerelease" label="Pre-release" color="warning" variant="subtle" />
        <a :href="release.url" title="Opens the release's own page, with every file it holds"
          >The release on GitHub</a
        >
      </div>
      <!-- Sanitized on the server, from the release's notes. -->
      <!-- eslint-disable-next-line vue/no-v-html -->
      <div v-if="release.notes" v-html="release.notes" />
      <p v-else>The release has no notes.</p>
    </section>
  </template>
</template>
