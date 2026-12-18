// @vitest-environment node
import { fileURLToPath } from 'node:url';
import { loadNuxtConfig } from 'nuxt/kit';
import { describe, expect, it } from 'vite-plus/test';

/** A site on the docs layer, whose config Nuxt resolves with the layer's. */
const site = fileURLToPath(new URL('../.playground', import.meta.url));
/** The docs layer's own folder, as Nuxt names a layer by it. */
const layer = fileURLToPath(new URL('..', import.meta.url));

describe('a docs site', () => {
  it('registers no component folder of the docs layer, and auto-imports nothing on its server', async () => {
    const { _layers: layers, nitro } = await loadNuxtConfig({ cwd: site });
    const docsLayer = layers.find(({ cwd }) => `${cwd}/` === layer);

    expect(docsLayer?.config.components).toBe(false);
    expect(nitro.imports).toBe(false);
  });
});
