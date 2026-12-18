import type { RouterConfig } from '@nuxt/schema';
import { showHeading } from './utils/heading.ts';

/**
 * A link to a heading on the same page brings it into view at once. A link to another page leaves
 * the scroll to that page, which starts at its top, in a scroll box of its own, or at the heading
 * the link names, once it shows.
 */
export default {
  scrollBehavior(to, from) {
    if (to.hash && to.path === from.path) {
      showHeading(to.hash);
    }
    return false;
  },
} satisfies RouterConfig;
