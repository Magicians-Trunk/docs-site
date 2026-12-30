import { useNuxtApp, useRouter } from '#imports';
import { nextTick } from 'vue';
import { mountSuspended, registerEndpoint } from '@nuxt/test-utils/runtime';
import DocsApp from '../app/app.vue';
import { pageReading, searchFiles, siteMap } from '../server/utils/site-pages.ts';
import type { Site } from '../server/utils/site.ts';
import { leadsToServed, SEARCH_FILE } from '../shared/docs.ts';

/** The site's three routes, as its Nitro server serves them, from `site`. */
export function serve(site: Site): void {
  registerEndpoint('/api/docs/site', () => siteMap(site));
  registerEndpoint(SEARCH_FILE, () => searchFiles(site));
  registerEndpoint('/api/docs/page', (event) => {
    const path = new URLSearchParams(event.node.req.url!.split('?')[1]).get('path')!;
    return pageReading(site, path) ?? new Response(null, { status: 404 });
  });
}

/** What a crawl found: every page it reached, and each link that leads to no page or heading. */
export interface Crawl {
  reached: string[];
  broken: string[];
}

/**
 * Opens `route` in the app, and gives way once the app has drawn its page. A page that finishes
 * while the router is still elsewhere, such as the page of the first mount, is not it.
 */
async function open(route: string): Promise<void> {
  const nuxtApp = useNuxtApp();
  const drawn = new Promise<void>((resolve) => {
    const off = nuxtApp.hook('page:finish', () => {
      if (useRouter().currentRoute.value.path !== route) {
        return;
      }
      off();
      void nextTick().then(resolve);
    });
  });
  await useRouter().push(route);
  await drawn;
}

/**
 * Every page of `site`, as a reader reaches it: from the first page, the crawl follows each link on
 * each page, and renders every page whole, frame and all. The app mounts once, and each page opens
 * in it as a followed link opens it. A link to the site leads nowhere unless the site has its page,
 * and, when it names a heading, the page shows that heading. A link to a path that the site serves
 * and that is no page leads there. A site with an `app.vue` of its own gives it as `App`.
 */
export async function crawl(site: Site, App: typeof DocsApp = DocsApp): Promise<Crawl> {
  serve(site);
  const routes = new Set(site.pages.map((page) => page.route));
  const ids = new Map<string, Set<string>>();
  const links: [string, string][] = [];
  const queue = ['/'];
  const app = await mountSuspended(App, { route: '/' });
  for (let route = queue.shift(); route !== undefined; route = queue.shift()) {
    if (ids.has(route) || !routes.has(route)) {
      continue;
    }
    if (useRouter().currentRoute.value.path !== route) {
      await open(route);
    }
    ids.set(route, new Set(app.findAll('[id]').map((each) => each.attributes('id')!)));
    for (const link of app.findAll('a[href]')) {
      const href = link.attributes('href')!;
      if (leadsToServed(site.served, href) || /^[a-z][a-z\d+.-]*:/i.test(href) || href === '#') {
        continue;
      }
      links.push([route, href]);
      queue.push(href.split('#')[0] || route);
    }
  }
  app.unmount();
  const broken = links.flatMap(([from, href]) => {
    const [path, id] = [href.split('#')[0]!, href.split('#')[1]];
    const shown = ids.get(path || from);
    return shown && (!id || shown.has(id)) ? [] : [`${from} -> ${href}`];
  });
  return { reached: [...ids.keys()], broken: [...new Set(broken)] };
}
